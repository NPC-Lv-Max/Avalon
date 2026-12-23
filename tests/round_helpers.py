def stack_card(page, role, pick):
    """Force a reproducible card at one position only, never via the player's controls."""
    page.evaluate("""([role, pick]) => {
        const create = RoundRules.create;
        RoundRules.create = (n, _, extras) => {
            RoundRules.create = create;
            const match = create(n, role, extras);
            const cards = match.players;
            [cards[0], cards[pick]] = [cards[pick], cards[0]];
            return match;
        };
    }""", [role, pick])
