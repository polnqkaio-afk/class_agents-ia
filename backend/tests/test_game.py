import unittest

from app.game.world import FarmWorld
from app.game.world import GameRuleError


class FarmWorldTests(unittest.TestCase):
    def setUp(self):
        self.world = FarmWorld()

    def test_worker_is_available_during_work_hours(self):
        npc = self.world.npcs[0]

        self.assertTrue(npc.is_available(9))
        self.assertFalse(npc.is_available(8))
        self.assertFalse(npc.is_available(17))

    def test_assigning_and_completing_a_task_updates_worker(self):
        state = self.world.assign_task("claude", "Planejar a colheita")

        self.assertFalse(state["npcs"][0]["available"])
        self.assertEqual(state["tasks"][0]["status"], "in_progress")
        self.assertFalse(state["npcs"][0]["live_execution_enabled"])

        state = self.world.complete_task(state["tasks"][0]["id"])

        self.assertTrue(state["npcs"][0]["available"])
        self.assertEqual(state["tasks"][0]["status"], "done")

    def test_cannot_assign_task_outside_npc_work_hours(self):
        self.world.hour = 18

        with self.assertRaises(GameRuleError):
            self.world.assign_task("claude", "Organizar a fazenda")

    def test_planting_requires_seed_and_watering_only_once_per_day(self):
        state = self.world.plant("plot-1")
        self.assertEqual(state["seeds"], 4)

        self.world.water("plot-1")
        with self.assertRaises(GameRuleError):
            self.world.water("plot-1")

        self.world.seeds = 0
        with self.assertRaises(GameRuleError):
            self.world.plant("plot-2")

    def test_watering_advances_crop_growth_at_day_change(self):
        self.world.plant("plot-1")
        self.world.water("plot-1")
        self.world.hour = 23

        state = self.world.advance_time()

        self.assertEqual(state["day"], 2)
        self.assertEqual(state["plots"][0]["days_to_harvest"], 2)
        self.assertFalse(state["plots"][0]["watered_today"])

    def test_map_respects_house_farm_and_hotel_room_limits(self):
        state = self.world.state()
        locations = state["map"]["locations"]

        self.assertEqual(
            sum(location["type"] == "house" for location in locations),
            state["map"]["limits"]["houses"],
        )
        self.assertEqual(
            sum(location["type"] == "farm" for location in locations),
            state["map"]["limits"]["farms"],
        )
        hotel = next(location for location in locations if location["type"] == "hotel")
        self.assertEqual(hotel["rooms"], state["map"]["limits"]["hotel_rooms"])
        residents = [npc for npc in state["npcs"] if npc["home_id"]]
        self.assertEqual(
            {npc["home_id"] for npc in residents},
            {f"house-{number}" for number in range(1, 5)},
        )

    def test_new_residents_require_manual_controller_integration(self):
        state = self.world.state()
        liora = next(npc for npc in state["npcs"] if npc["id"] == "liora")
        self.assertEqual(liora["integration_status"], "pending")
        self.assertFalse(liora["available"])
        self.assertEqual(liora["activity"], "Aguardando integração")

        state = self.world.assign_controller("liora", "character-agent")
        liora = next(npc for npc in state["npcs"] if npc["id"] == "liora")
        self.assertEqual(liora["integration_status"], "integrated")
        self.assertEqual(liora["controller_agent_name"], "Agente de Personagens")
        self.assertTrue(liora["available"])

    def test_existing_agent_is_automatic_and_map_agent_cannot_control_residents(self):
        with self.assertRaises(GameRuleError):
            self.world.assign_controller("claude", "character-agent")
        with self.assertRaises(GameRuleError):
            self.world.assign_controller("liora", "map-agent")


if __name__ == "__main__":
    unittest.main()
