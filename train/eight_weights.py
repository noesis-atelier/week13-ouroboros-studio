# eight_weights.py - the eight weights of the "Never forgets" sketch, trained by PyTorch with the same rule.
# The sketch does this by hand in three lines of draw(); here autograd finds the slope and SGD takes the step.
# Run: uv run --no-project --index-url https://download.pytorch.org/whl/cpu --with torch --with numpy python eight_weights.py
import torch

A = [[60, 210], [140, 170], [220, 130], [300, 230]]  # lesson A: the white dots, as [x, y]
B = [[380, 120], [460, 240], [540, 140], [620, 210]]  # lesson B: the teal dots
centres = torch.arange(8) * 80.0 + 60  # where each weight's hill stands: 60, 140, ... 620


def hills(x, reach):  # the sketch's hill(x, i), for all eight i at once
    return torch.exp(-(((x - centres) / reach) ** 2))


def train(dots, reach, steps=20000, seed=2026):
    torch.manual_seed(seed)
    weights = torch.zeros(8, requires_grad=True)
    step = torch.optim.SGD([weights], lr=0.3)  # 0.3 on the squared miss is the sketch's 0.6 on the miss
    for _ in range(steps):
        x, y = dots[torch.randint(len(dots), (1,)).item()]  # pick one dot of the lesson
        miss = 180 + weights @ hills(x, reach) - y  # how far the curve is from it
        step.zero_grad()
        (miss**2).backward()  # autograd: the slope of the squared miss for each weight
        step.step()  # move each weight against it
    return weights.detach()


def off_by(weights, dots, reach):  # the sketch's "off by" label: the average distance to a lesson's dots
    return sum(abs(180 + weights @ hills(x, reach) - y).item() for x, y in dots) / len(dots)


for reach in (80, 10):
    for name, dots in (("lesson A only", A), ("both lessons", A + B)):
        w = train(dots, reach)
        print(f"reach {reach}, {name}: weights {[round(v) for v in w.tolist()]}"
              f" | lesson A off by {off_by(w, A, reach):.2f} px, lesson B off by {off_by(w, B, reach):.2f} px")
