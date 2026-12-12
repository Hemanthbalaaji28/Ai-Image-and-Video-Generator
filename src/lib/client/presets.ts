export interface ExplorePreset {
  id: string;
  title: string;
  category: string;
  type: "image" | "video";
  hint: string;
  prompt: string;
  gradient: string;
  icon: string;
}

export const EXPLORE_CATEGORIES = [
  "All",
  "Architecture",
  "Nature",
  "Sci-fi",
  "Portraits",
  "Product",
  "Cinematic",
] as const;

export const EXPLORE_PRESETS: ExplorePreset[] = [
  {
    id: "alpine-observatory",
    title: "Alpine observatory",
    category: "Architecture",
    type: "image",
    hint: "Flux · editorial",
    prompt:
      "Minimalist concrete astronomical observatory perched on a snowy alpine ridge under a crisp starry sky, distant aurora glow, long exposure, quiet atmosphere.",
    gradient: "from-[#1c202b] via-[#141720] to-[#0f3138]",
    icon: "telescope",
  },
  {
    id: "frosted-botanical",
    title: "Frosted glass botanical",
    category: "Nature",
    type: "image",
    hint: "Stability · macro",
    prompt:
      "Translucent frosted glass botanical sculpture of a fern, soft diffused studio light, pale mint highlights, macro detail, dark slate backdrop, museum lighting.",
    gradient: "from-[#0f3138] via-[#10131a] to-[#1c202b]",
    icon: "local_florist",
  },
  {
    id: "neon-metropolis",
    title: "Neon metropolis at dusk",
    category: "Sci-fi",
    type: "image",
    hint: "Flux · cinematic",
    prompt:
      "Wide-angle architectural concept art of a dense futuristic metropolis at twilight, flying cars gliding along layered skyways, rain-slicked elevated highways reflecting amber and cyan signage, 35mm lens.",
    gradient: "from-[#2b1f5c] via-[#141720] to-[#0b0d12]",
    icon: "location_city",
  },
  {
    id: "editorial-portrait",
    title: "Editorial studio portrait",
    category: "Portraits",
    type: "image",
    hint: "Stability · studio",
    prompt:
      "Editorial studio portrait in a structured dark wool coat, soft directional key light, subtle cyan rim light, dark slate backdrop, medium format detail, calm confident expression.",
    gradient: "from-[#252a38] via-[#141720] to-[#2b1f5c]",
    icon: "person",
  },
  {
    id: "titanium-watch",
    title: "Titanium chronograph",
    category: "Product",
    type: "image",
    hint: "Flux · product",
    prompt:
      "Brushed titanium chronograph resting on dark volcanic basalt stone, crisp studio rim lighting, shallow depth of field, precise reflections, luxury catalog photography.",
    gradient: "from-[#1c202b] via-[#0b0d12] to-[#10131a]",
    icon: "watch",
  },
  {
    id: "desert-monolith",
    title: "Desert monolith",
    category: "Architecture",
    type: "image",
    hint: "Flux · minimal",
    prompt:
      "Monolithic polished stone pavilion in a vast desert at golden hour, long geometric shadows, warm sand and cool sky contrast, architectural photography, wide composition.",
    gradient: "from-[#2b1f28] via-[#141720] to-[#10131a]",
    icon: "crop_square",
  },
  {
    id: "glacier-river",
    title: "Glacier river aerial",
    category: "Nature",
    type: "image",
    hint: "Stability · aerial",
    prompt:
      "Aerial view of a glacial river braiding through black volcanic sand, turquoise meltwater channels, soft overcast light, high detail, natural color grading.",
    gradient: "from-[#0f3138] via-[#10131a] to-[#141720]",
    icon: "water",
  },
  {
    id: "noir-interior",
    title: "Noir penthouse",
    category: "Cinematic",
    type: "image",
    hint: "Flux · interior",
    prompt:
      "Moody noir penthouse interior at night, floor-to-ceiling windows overlooking a city, single warm lamp, deep shadows, muted palette, cinematic anamorphic framing.",
    gradient: "from-[#141720] via-[#0b0d12] to-[#252a38]",
    icon: "chair",
  },
  {
    id: "highway-motion",
    title: "Night highway tracking",
    category: "Cinematic",
    type: "video",
    hint: "5s · tracking",
    prompt:
      "Low-angle tracking shot of a matte black sports car accelerating along a wet elevated highway at night, continuous 24fps reflections of amber and cyan towers sweeping across the hood.",
    gradient: "from-[#2b1f5c] via-[#10131a] to-[#0f3138]",
    icon: "videocam",
  },
  {
    id: "aerial-towers",
    title: "Aerial tower flythrough",
    category: "Sci-fi",
    type: "video",
    hint: "10s · pan",
    prompt:
      "Slow aerial pan across futuristic glass towers at dusk, helipads glowing, drifting fog between spires, continuous camera move, calm motion intensity.",
    gradient: "from-[#0f3138] via-[#141720] to-[#2b1f5c]",
    icon: "flight",
  },
  {
    id: "rain-window",
    title: "Rain on window",
    category: "Cinematic",
    type: "video",
    hint: "5s · static",
    prompt:
      "Static macro shot of rain running down a city window at night, neon reflections blooming and sliding, shallow depth of field, gentle motion, intimate mood.",
    gradient: "from-[#141720] via-[#1c202b] to-[#0f3138]",
    icon: "rainy",
  },
  {
    id: "dune-drift",
    title: "Dune drift",
    category: "Nature",
    type: "video",
    hint: "8s · pan",
    prompt:
      "Slow lateral pan across rippled desert dunes at sunset, fine sand drifting in the wind, long shadows, warm amber tones, steady cinematic movement.",
    gradient: "from-[#2b1f28] via-[#141720] to-[#10131a]",
    icon: "landscape",
  },
];
