"""The demo's world plays from its first scene to its last on the real event log, which refuses an event with a field
missing, so a field an event gains later cannot break the demo unseen."""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from demo.world import World
from kandu.state import StateStore

STORY = ("new_task", "wake", "size", "release", "build", "review", "blocker", "second_review", "approve_21", "ship_21",
         "done_21", "ship_7", "deploy_7", "done_7")


class DemoTest(unittest.TestCase):
    def test_the_world_starts_and_plays_its_whole_story(self):
        for lang in ("en", "fa"):
            with self.subTest(lang=lang), tempfile.TemporaryDirectory() as tmp:
                logs = Path(tmp) / "logs"
                logs.mkdir()
                store = StateStore(Path(tmp) / "state")
                world = World(store, logs, lang)
                with mock.patch.object(World, "play_log"):  # it types for seconds in a thread of its own
                    world.seed()
                    for scene in STORY:
                        getattr(world, scene)()
                looks = [e for day in store.days() for e in store.events(day) if e["type"] == "queen_finished"]
                self.assertEqual(len(looks), 2)
                self.assertEqual(store.read_current()["workers"][0]["task"].split("#")[1], "18")


if __name__ == "__main__":
    unittest.main()
