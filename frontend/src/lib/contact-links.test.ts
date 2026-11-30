import { describe, expect, it } from "vitest";

import { contactAction } from "@/lib/contact-links";

describe("contactAction", () => {
  it("sends a WhatsApp number to wa.me as bare digits", () => {
    // wa.me rejects "+", spaces and punctuation.
    expect(contactAction("whatsapp", "+33 6 12 34 56 78")?.href).toBe(
      "https://wa.me/33612345678",
    );
    expect(contactAction("whatsapp", "06.12.34.56.78")?.href).toBe(
      "https://wa.me/0612345678",
    );
  });

  it("handles a Telegram username or a phone number", () => {
    expect(contactAction("telegram", "@marie")?.href).toBe(
      "https://t.me/marie",
    );
    expect(contactAction("telegram", "https://t.me/marie")?.href).toBe(
      "https://t.me/marie",
    );
    // A phone contact needs the + form, not a username.
    expect(contactAction("telegram", "+33 6 12 34 56 78")?.href).toBe(
      "https://t.me/+33612345678",
    );
  });

  it("normalizes an Instagram handle or profile URL", () => {
    expect(contactAction("instagram", "@marie.d")?.href).toBe(
      "https://instagram.com/marie.d",
    );
    expect(
      contactAction("instagram", "https://www.instagram.com/marie.d/")?.href,
    ).toBe("https://instagram.com/marie.d");
  });

  it("uses the plain schemes for phone and email", () => {
    expect(contactAction("phone", "+33 6 12 34 56 78")?.href).toBe(
      "tel:+33612345678",
    );
    expect(contactAction("email", "marie@example.io")?.href).toBe(
      "mailto:marie@example.io",
    );
  });

  it("returns null rather than a broken link for unusable values", () => {
    expect(contactAction("whatsapp", "  ")).toBeNull();
    expect(contactAction("phone", "n/a")).toBeNull();
    expect(contactAction("instagram", "@")).toBeNull();
  });
});
