import { useCallback, type ComponentProps } from "react";
import { Slider } from "@/components/ui/slider";

/** The shared slider labels its root; name the keyboard-focusable thumb as well. */
export function ToolSlider(props: ComponentProps<typeof Slider>) {
  const label = props["aria-label"];
  const ref = useCallback((element: HTMLSpanElement | null) => {
    if (label) element?.querySelector('[role="slider"]')?.setAttribute("aria-label", label);
  }, [label]);
  return <Slider {...props} ref={ref} />;
}
