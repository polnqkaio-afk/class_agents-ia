class PersonalitySystem:
    def traits_for_context(self, traits: dict[str, float]) -> dict[str, int]:
        return {
            name: round(max(0.0, min(1.0, value)) * 100)
            for name, value in traits.items()
        }
