import { battlesFeature } from "@/features/battles";
import { governorsFeature } from "@/features/governors";
import { planetsFeature } from "@/features/planets";
import type { Feature } from "./feature";

/** Every tool, in tab order. The first is the default view. A new tool is one line here. */
export const FEATURES: Feature[] = [planetsFeature, governorsFeature, battlesFeature];
