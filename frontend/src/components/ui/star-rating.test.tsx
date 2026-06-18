import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StarRating } from "@/components/ui/star-rating";

describe("StarRating", () => {
  it("renders read-only stars without buttons when no onChange", () => {
    render(<StarRating value={3} />);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "3 sur 5");
  });

  it("is interactive and reports the clicked star when onChange is given", () => {
    const onChange = vi.fn();
    render(<StarRating value={0} onChange={onChange} />);
    const stars = screen.getAllByRole("radio");
    expect(stars).toHaveLength(5);
    fireEvent.click(stars[3]);
    expect(onChange).toHaveBeenCalledWith(4);
  });
});
