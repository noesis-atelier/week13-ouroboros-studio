# forget_nano.py - train Ouroboros-Nano on the poem, then on everyday sentences.
# Does it still know the poem? Run: uv run --no-project --index-url https://download.pytorch.org/whl/cpu --with torch --with numpy train/forget_nano.py [seed]
import math, sys
import torch
from train_ouroboros_nano import OuroborosNano, POETIC_SEED_LINES, set_deterministic, tokenize_lines, train_model

EVERYDAY = """my sister drives the blue car to work every monday morning .
the bus was late again so i walked to the office .
we bought bread eggs and cheese at the corner shop .
the kitchen sink is full of dirty plates and cups .
please send me the report before lunch on friday .
our neighbor has a big brown dog that barks at cats .
i forgot my phone charger at the hotel last week .
the train to boston leaves at seven fifteen tonight .
my brother plays soccer with his friends after school .
the printer on the second floor is out of paper again .
she cooked rice beans and chicken for the whole family .
we need to pay the electric bill by the end of the month .
the doctor told me to sleep eight hours every night .
my laptop battery dies after two hours of video calls .
the grocery store closes at nine on sunday evenings .
he left his umbrella on the bus this afternoon .
our teacher gave us homework for the long weekend .
the coffee machine in the lobby is broken again .
i paid twelve dollars for a sandwich and a soda .
the parking lot behind the library is always full .
my mother calls me every sunday to ask about work .
the landlord will fix the heater next tuesday morning .
they moved to a bigger apartment near the park .
remember to lock the front door when you leave the house ."""

A, B = tokenize_lines(POETIC_SEED_LINES), tokenize_lines(EVERYDAY.splitlines())
itos = sorted(set(A + B))
a, b = [itos.index(w) for w in A], [itos.index(w) for w in B]
new_ids = b  # what it learns next. Edit: b + a (re-read the poem, 50%) or b * 9 + a (10%)


def loss_on(m, ids):  # average surprise per next word, in nats; chance per word = e^-loss
    x, y = (torch.tensor([ids[i + o : i + o + 16] for i in range(0, len(ids) - 16, 16)]) for o in (0, 1))
    return m(x, y)[1].item()


seed = int(sys.argv[1]) if len(sys.argv) > 1 else 2026
set_deterministic(seed)
m = OuroborosNano(len(itos))
train_model(m, a, steps=160, lr=0.011, batch_size=24, seed=seed)
p0, e0 = loss_on(m, a), loss_on(m, b)
train_model(m, new_ids, steps=150, lr=0.010, batch_size=24, seed=seed + 1)
p1, e1 = loss_on(m, a), loss_on(m, b)
print(f"poem loss {p0:.2f} -> {p1:.2f}  (chance per word {math.exp(-p0):.0%} -> {math.exp(-p1):.2%})")
print(f"everyday loss {e0:.2f} -> {e1:.2f}  (chance per word {math.exp(-e0):.2%} -> {math.exp(-e1):.0%})")
