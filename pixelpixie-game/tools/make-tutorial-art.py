"""Compose the tutorial's invalid-move card with original water pixies."""

from pathlib import Path

from PIL import Image, ImageDraw


game = Path(__file__).resolve().parents[1]
legacy = game.parent / "PixelPixie-master"
water = legacy / "Objc" / "Resource" / "water"
pictures = legacy / "Pictures"
# Match the display scale of the 196 px original crop in the left column.
scale = 132 / 196
image = Image.new("RGBA", (144, 280))
draw = ImageDraw.Draw(image)


def pixel_icon(rows, cx, cy, scale, palette):
    x = cx - len(rows[0]) * scale // 2
    y = cy - len(rows) * scale // 2
    for row, line in enumerate(rows):
        for col, key in enumerate(line):
            if key in palette:
                left, top = x + col * scale, y + row * scale
                draw.rectangle((left, top, left + scale - 1, top + scale - 1), fill=palette[key])


def pixie(level, cx, cy):
    with Image.open(water / f"water_stop_{level}_0_000@2x.png") as original:
        sprite = original.convert("RGBA")
        sprite = sprite.crop(sprite.getbbox())
        size = tuple(round(n * scale) for n in sprite.size)
        sprite = sprite.resize(size, Image.Resampling.NEAREST)
    image.alpha_composite(sprite, (cx - size[0] // 2, cy - size[1] // 2))
    bx, by = cx + size[0] // 2 - 9, cy + size[1] // 2 - 10
    # Match the game's level-1 and level-2 tier badges, independent of body color.
    draw.rounded_rectangle((bx, by, bx + 13, by + 13), radius=2, fill=("#255a91", "#91dc42")[level - 1])
    # Use the dark Mouse plane for bright green; blue still uses the light plane.
    row_y = 16 if level == 2 else 112
    with Image.open(game / "assets" / "mouse-atlas.png") as atlas:
        digit = atlas.convert("RGBA").crop((level * 16, row_y, (level + 1) * 16, row_y + 16))
        digit = digit.crop(digit.getbbox())
    image.alpha_composite(digit, (bx + (14 - digit.width) // 2, by + (14 - digit.height) // 2))


def original_hand(cx, cy):
    # Frame 08 leaves the fingertip on white; frame 09 leaves the palm and wrist on
    # white. Align the two by their 57 px vertical offset to avoid copying blue pixels.
    with Image.open(pictures / "tutorial@2x08.png") as upper, Image.open(pictures / "tutorial@2x09.png") as lower:
        hand = Image.new("RGBA", (80, 79), "white")
        hand.paste(upper.convert("RGBA").crop((312, 625, 392, 655)), (0, 0))
        hand.paste(lower.convert("RGBA").crop((312, 712, 392, 761)), (0, 30))
    size = tuple(round(n * scale * 0.8) for n in hand.size)
    hand = hand.resize(size, Image.Resampling.NEAREST)
    image.alpha_composite(hand, (cx - size[0] // 2, cy - size[1] // 2))


pixie(2, 53, 85)
pixie(1, 53, 217)
pixel_icon(
    ("##.....##", "###...###", ".###.###.", "..#####..", "...###...",
     "..#####..", ".###.###.", "###...###", "##.....##"),
    53, 151, 2, {"#": "#d54345"},
)
original_hand(112, 100)
pixel_icon(
    ("...###...", "...###...", "...###...", "...###...", "...###...",
     "#########", ".#######.", "..#####..", "...###...", "....#...."),
    112, 174, 2, {"#": "#3e5055"},
)

image.save(game / "assets" / "tutorial-no-match.png", optimize=True)
