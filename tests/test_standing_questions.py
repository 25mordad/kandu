import unittest

from kandu import queen

TASK = "acme-org/website#1"


def at(clock, type, **fields):
    return {"ts": f"2026-12-20T10:{clock}+00:00", "type": type, **fields}


def ask():
    return at("00:00", "queen_decided", task=TASK, action="ask_user", note="Merge it?")


def look(run_id, ended, took_ms=None):
    """Her look: the run's end, with how long it took, then her `queen_finished` a moment later."""
    run = at(ended, "run_finished", task=None, run_id=run_id, role="queen")
    if took_ms is not None:
        run["duration_ms"] = took_ms
    return [run, at(ended, "queen_finished", task=None, run_id=run_id, brief="b")]


def standing(events):
    return [e["task"] for e in queen.standing_questions(events)]


class StandingQuestionsTest(unittest.TestCase):
    """Her question stays on the dashboard until a look that was given what is new on the task judges it again."""

    def test_a_look_that_started_before_the_news_leaves_the_question(self):
        news = at("00:30", "review_finished", task=TASK, verdict="ok")
        events = [ask(), news] + look("q-1", "01:00", took_ms=60_000)  # it started 10:00:00, before the news
        self.assertEqual(standing(events), [TASK])

    def test_a_look_that_started_after_the_news_takes_the_question_down(self):
        news = at("00:30", "review_finished", task=TASK, verdict="ok")
        events = [ask(), news] + look("q-1", "01:00", took_ms=60_000) + look("q-2", "03:00", took_ms=60_000)
        self.assertEqual(standing(events), [])

    def test_a_look_of_unknown_length_counts_from_its_end(self):
        news = at("00:30", "review_finished", task=TASK, verdict="ok")
        self.assertEqual(standing([ask(), news] + look("q-1", "01:00")), [])

    def test_a_news_stamped_in_the_second_after_her_start_counts_as_given_to_her(self):
        news = at("00:01", "review_finished", task=TASK, verdict="ok")  # whole seconds: it may be 10:00:00.9
        events = [ask(), news] + look("q-1", "01:00", took_ms=59_500)  # started 10:00:00.5
        self.assertEqual(standing(events), [])

    def test_her_own_refusal_record_is_nothing_new(self):
        refused = at("00:30", "queen_refused", task=TASK, action="merge", reason="r")
        events = [ask(), refused] + look("q-1", "03:00", took_ms=60_000)
        self.assertEqual(standing(events), [TASK])


if __name__ == "__main__":
    unittest.main()
