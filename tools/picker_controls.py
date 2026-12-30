"""Shared browser interactions for the collection's colour picker."""


def open_adjustments(page):
    panel = page.locator(".original-picker .picker-adjust")
    if not panel.evaluate("el => el.open"):
        panel.locator("summary").click()
    assert panel.locator(".pick-count").is_visible()


def swatch_hexes(page):
    return page.locator(".pick-strip button").evaluate_all("buttons => buttons.map(b => b.title)")
