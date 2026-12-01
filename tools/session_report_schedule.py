"""Select due sessions using only the saved weekend schedule and attempt records."""
import argparse
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import report_attempts
from weekend_report import ROOT, load_json, stamp, weekend_session_names

KST = timezone(timedelta(hours=9))
DELAY = timedelta(hours=3)
RETRY_DELAY = timedelta(hours=6)
AUTOMATIC_WEEKDAYS = (4, 5, 6, 0)  # Friday, Saturday, Sunday, Monday in KST


def automatic_resumed(now, pause_config):
    """Apply the saved restart date on the runner, without a local PC or API call.

    Missing or invalid configuration fails closed: it must not silently enable
    scheduled collection before the operator's requested restart.
    """
    try:
        resume_at = stamp(load_json(pause_config)["resume_at"])
        return resume_at.tzinfo is not None and now >= resume_at
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return False


def session_catalog(reports):
    """Saved schedule only: catalog/sessions.json, then newer weekend-*/sessions.json."""
    sessions = {}
    paths = [Path(reports) / "catalog" / "sessions.json"]
    paths += sorted(Path(reports).glob("weekend-*/sessions.json"))
    for path in paths:
        try:
            value = load_json(path)
        except (OSError, ValueError):
            continue
        for session in value if isinstance(value, list) else []:
            if isinstance(session, dict) and session.get("session_key") is not None:
                sessions[session["session_key"]] = session
    return list(sessions.values())


def automatic_day(now):
    return now.astimezone(KST).weekday() in AUTOMATIC_WEEKDAYS


def weekend_start(moment):
    local_date = moment.astimezone(KST).date()
    return local_date - timedelta(days=(local_date.weekday() - 4) % 7)


def session_end(session, attempt=None):
    """An explicit actual end (session metadata or a recorded later end) beats the scheduled end."""
    for value in (
        (attempt or {}).get("actual_end"),
        session.get("actual_date_end"),
    ):
        if value:
            return stamp(value)
    return stamp(session["date_end"])


def processed(session, reports, end):
    path = Path(reports) / f"weekend-{session['meeting_key']}" / "data" / f"{session['session_key']}.json"
    try:
        snapshot = load_json(path)
        collected = stamp(snapshot["fetched_at"])
        complete = all(snapshot.get("data", {}).get(k) for k in ("drivers", "laps", "session_result"))
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return False
    return snapshot.get("data_source") != "fastf1" and complete and collected >= end + DELAY


def due_sessions(sessions, reports, now, auth_configured=False):
    """First attempts and delayed retries for the current race weekend."""
    if not automatic_day(now):
        return None, []
    attempts = report_attempts.load(reports)
    by_meeting = {}
    for session in sessions:
        by_meeting.setdefault(session.get("meeting_key"), []).append(session)
    allowed = {key: weekend_session_names(rows) for key, rows in by_meeting.items()}
    due = []
    recovery = []
    for session in sessions:
        if session.get("session_name") not in allowed[session.get("meeting_key")] or session.get("is_cancelled"):
            continue
        attempt = attempts.get(str(session.get("session_key")))
        try:
            end = session_end(session, attempt)
        except (KeyError, ValueError, TypeError, AttributeError):
            continue
        ready_at = end + DELAY
        if now < ready_at or weekend_start(ready_at) != weekend_start(now):
            continue
        if processed(session, reports, end) and (attempt or {}).get("status") != "partial":
            continue
        if attempt and attempt.get("status") != "deferred_end_later":
            if (attempt.get("status") not in report_attempts.RETRYABLE
                    or attempt.get("retry_at") or attempt.get("auth_retry_at")):
                continue
            if attempt.get("status") == "fastf1_provisional" and not auth_configured:
                continue
            try:
                first_attempt = stamp(attempt["first_attempt_at"])
                if now >= first_attempt + RETRY_DELAY:
                    recovery.append((end, session))
            except (KeyError, ValueError, TypeError, AttributeError):
                continue
            continue
        due.append((end, session))
    due = due or recovery
    if not due:
        return None, []
    meeting = min(due, key=lambda item: item[0])[1]["meeting_key"]
    keys = sorted(s["session_key"] for _, s in due if s["meeting_key"] == meeting)
    return meeting, keys


def due_meeting(sessions, reports, now):
    return due_sessions(sessions, reports, now)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reports", type=Path, default=ROOT / "reports")
    parser.add_argument("--manual", action="store_true", help="Explicit user request; no weekday or window limit")
    parser.add_argument("--meeting", type=int)
    parser.add_argument("--pause-config", type=Path, default=ROOT / ".github/report-pause.json")
    args = parser.parse_args()
    now = datetime.now(timezone.utc)
    if args.manual:
        meeting, keys = args.meeting, []
    elif automatic_resumed(now, args.pause_config):
        meeting, keys = due_sessions(session_catalog(args.reports), args.reports, now,
                                     auth_configured=os.environ.get("OPENF1_AUTH_CONFIGURED") == "true")
    else:
        meeting, keys = None, []
    run = args.manual or meeting is not None
    output = (
        f"run={'true' if run else 'false'}\nmeeting={meeting or ''}\n"
        f"sessions={','.join(str(k) for k in keys)}\n"
    )
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
            handle.write(output)
    print(output, end="")


if __name__ == "__main__":
    main()
