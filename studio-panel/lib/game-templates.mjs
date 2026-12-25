export const GAME_TEMPLATES = [
  {
    id: "party-plaza",
    name: "Party Plaza",
    tagline: "A bright hub with trampolines, a sky obby, pets, and automatic party minigames.",
    theme: "candy",
    badge: "All-in-one",
  },
  {
    id: "sky-obby",
    name: "Sky Obby Adventure",
    tagline: "A sunset floating obstacle course with moving gliders, spinners, checkpoints, and a portal summit.",
    theme: "sunset",
    badge: "Obstacle course",
  },
  {
    id: "moon-base",
    name: "Cosmic Moon Base",
    tagline: "Low-gravity moon jumps under the stars, glowing craters, and Moonstone rewards.",
    theme: "space",
    badge: "Low gravity",
  },
  {
    id: "forest-hangout",
    name: "Cozy Forest Hangout",
    tagline: "A chill enchanted park with talking friends, glowing fireflies, pets, and sparkle trails.",
    theme: "forest",
    badge: "Hangout",
  },
];

export function createTemplateConfig(templateId, customTitle) {
  const cleanTitle = typeof customTitle === "string" && customTitle.trim() ? customTitle.trim() : null;

  if (templateId === "sky-obby") {
    const title = cleanTitle || "Sunset Sky Obby";
    return {
      version: 1,
      game: {
        title,
        subtitle: "Leap across floating sunset islands and reach the summit!",
        theme: "sunset",
        clockTime: 17.5,
        gravity: 185,
      },
      player: {
        walkSpeed: 22,
        jumpPower: 60,
        starterCurrency: 15,
        trailEnabled: true,
        trailColor: "#FF7E5F",
      },
      currency: {
        name: "Sunbeams",
        emoji: "☀️",
      },
      world: {
        hub: {
          size: 72,
          floorColor: "#FFF3E4",
          accentColor: "#FF7E5F",
          welcomeSign: `Welcome to ${title}!`,
        },
        platforms: [
          { id: "obby-1", name: "Warm-Up Step", position: [0, 5, -46], size: [14, 2, 12], color: "#FEB47B", motion: "static" },
          { id: "obby-2", name: "Sunset Slider", position: [0, 10, -64], size: [12, 2, 10], color: "#FF7E5F", motion: "moving", moveOffset: [16, 0, 0], moveSpeed: 1.5 },
          { id: "obby-3", name: "Golden Spinner", position: [0, 15, -82], size: [14, 2, 14], color: "#FFE066", motion: "spinning", spinSpeed: 1.3 },
          { id: "obby-4", name: "Cloud Hopper", position: [14, 20, -98], size: [12, 2, 12], color: "#FF9CE3", motion: "moving", moveOffset: [0, 5, 0], moveSpeed: 1.4 },
          { id: "obby-5", name: "Sky Bridge", position: [0, 26, -116], size: [10, 2, 16], color: "#7AE7FF", motion: "static" },
          { id: "obby-summit", name: "Sunset Summit", position: [0, 30, -138], size: [26, 3, 26], color: "#FFE066", motion: "static" },
        ],
        bouncePads: [
          { id: "obby-start-bounce", name: "Launch Pad", position: [0, 1.5, -32], size: [8, 1.5, 8], color: "#FF7E5F", power: 92 },
          { id: "summit-bounce", name: "Victory Trampoline", position: [-7, 32, -138], size: [8, 1.5, 8], color: "#FF5EC4", power: 120 },
        ],
        speedPads: [
          { id: "runway-turbo", name: "Sunset Sprint", position: [18, 1.2, -10], size: [8, 1, 14], color: "#FEB47B", boostSpeed: 44, duration: 5 },
        ],
        collectibles: [
          { id: "sun-1", position: [0, 9, -46], value: 5, color: "#FFE066", respawnSeconds: 10 },
          { id: "sun-2", position: [0, 19, -82], value: 10, color: "#FF7E5F", respawnSeconds: 12 },
          { id: "sun-3", position: [14, 26, -98], value: 15, color: "#FF9CE3", respawnSeconds: 15 },
          { id: "sun-jackpot", position: [0, 36, -138], value: 35, color: "#FFE066", respawnSeconds: 20 },
        ],
        checkpoints: [
          { id: "cp-1", name: "Base Camp", order: 1, position: [0, 1.2, -24], color: "#FEB47B" },
          { id: "cp-2", name: "Halfway Perch", order: 2, position: [0, 27.5, -116], color: "#7AE7FF" },
          { id: "cp-3", name: "Summit Flag", order: 3, position: [0, 32, -138], color: "#FFE066" },
        ],
        portals: [
          { id: "portal-summit-home", name: "Back to Start", position: [8, 35, -138], targetPosition: [0, 6, 8], color: "#FF7E5F" },
        ],
        npcs: [
          {
            id: "npc-sunny",
            name: "Sunny the Coach",
            position: [12, 4, 12],
            shirtColor: "#FF7E5F",
            accentColor: "#FFE066",
            lines: [
              `Ready to climb ${title}?`,
              "Touch each glowing checkpoint pad so you always keep your progress!",
              "Collect Sunbeams on the way up to unlock Moon Jump boots in the Shop.",
            ],
          },
        ],
      },
      shop: [
        { id: "trail-sunset", name: "Sunset Ribbon Trail", description: "A glowing peach and gold trail behind every jump!", type: "trail", price: 15, color: "#FF7E5F", secondaryColor: "#FFE066" },
        { id: "boost-dash-shoes", name: "Cloud Dash Shoes", description: "Zip across moving platforms faster!", type: "speed", price: 25, color: "#FEB47B", bonus: 14 },
        { id: "boost-sky-springs", name: "Sky Spring Boots", description: "Extra jump power for tough gaps!", type: "jump", price: 30, color: "#7AE7FF", bonus: 26 },
        { id: "pet-sun-sprite", name: "Floating Sun Sprite", description: "A cheerful golden orb buddy that cheers you on!", type: "pet", price: 40, color: "#FFE066", shape: "ball" },
      ],
      minigames: {
        enabled: true,
        intermissionSeconds: 25,
        roundSeconds: 25,
        winReward: 20,
        participationReward: 5,
        rotation: ["StarShower", "ColorDrop"],
      },
    };
  }

  if (templateId === "moon-base") {
    const title = cleanTitle || "Cosmic Moon Base";
    return {
      version: 1,
      game: {
        title,
        subtitle: "Float across craters, collect Moonstones, and explore the stars!",
        theme: "space",
        clockTime: 21.5,
        gravity: 92,
      },
      player: {
        walkSpeed: 21,
        jumpPower: 52,
        starterCurrency: 25,
        trailEnabled: true,
        trailColor: "#9B72FF",
      },
      currency: {
        name: "Moonstones",
        emoji: "🌙",
      },
      world: {
        hub: {
          size: 88,
          floorColor: "#261E4A",
          accentColor: "#9B72FF",
          welcomeSign: `Welcome to ${title}!`,
        },
        platforms: [
          { id: "moon-1", name: "Crater Ridge", position: [0, 8, -56], size: [14, 2, 14], color: "#5CE1E6", motion: "static" },
          { id: "moon-2", name: "Orbit Shuttle", position: [0, 16, -78], size: [12, 2, 12], color: "#9B72FF", motion: "moving", moveOffset: [16, 0, 0], moveSpeed: 1.2 },
          { id: "moon-3", name: "Saturn Ring", position: [0, 24, -100], size: [16, 2, 16], color: "#C49BFF", motion: "spinning", spinSpeed: 1.0 },
          { id: "moon-4", name: "Starlight Station", position: [0, 32, -124], size: [24, 3, 24], color: "#3B2D70", motion: "static" },
        ],
        bouncePads: [
          { id: "moon-geyser-1", name: "Moon Geyser", position: [-22, 1.5, -12], size: [9, 1.5, 9], color: "#5CE1E6", power: 95 },
          { id: "moon-geyser-2", name: "Crater Launcher", position: [0, 1.5, -38], size: [8, 1.5, 8], color: "#9B72FF", power: 85 },
        ],
        speedPads: [
          { id: "moon-warp", name: "Warp Runway", position: [22, 1.2, -10], size: [8, 1, 14], color: "#5CE1E6", boostSpeed: 40, duration: 5 },
        ],
        collectibles: [
          { id: "stone-1", position: [-14, 5, -16], value: 5, color: "#5CE1E6", respawnSeconds: 10 },
          { id: "stone-2", position: [14, 5, -16], value: 5, color: "#C49BFF", respawnSeconds: 10 },
          { id: "stone-3", position: [0, 14, -56], value: 10, color: "#FFE066", respawnSeconds: 12 },
          { id: "stone-4", position: [0, 38, -124], value: 30, color: "#5CE1E6", respawnSeconds: 20 },
        ],
        checkpoints: [
          { id: "moon-cp-1", name: "Airlock Pad", order: 1, position: [0, 1.2, -30], color: "#5CE1E6" },
          { id: "moon-cp-2", name: "Starlight Station", order: 2, position: [0, 34, -124], color: "#C49BFF" },
        ],
        portals: [
          { id: "moon-return", name: "Warp to Base", position: [8, 37, -124], targetPosition: [0, 6, 8], color: "#5CE1E6" },
        ],
        npcs: [
          {
            id: "npc-nova",
            name: "Nova the Astronaut",
            position: [12, 4, 12],
            shirtColor: "#9B72FF",
            accentColor: "#5CE1E6",
            lines: [
              `Greetings, explorer! Welcome to ${title}!`,
              "Notice how floaty your jumps are? Gravity is turned way down on the Moon!",
              "Try leaping onto the Crater Launcher and see how high you can fly.",
            ],
          },
        ],
      },
      shop: [
        { id: "trail-comet", name: "Comet Dust Trail", description: "Leaves a glowing purple-to-cyan stardust wake!", type: "trail", price: 15, color: "#9B72FF", secondaryColor: "#5CE1E6" },
        { id: "boost-jet-boots", name: "Jetstream Boots", description: "Glide across moon craters at light speed!", type: "speed", price: 25, color: "#5CE1E6", bonus: 14 },
        { id: "boost-zero-g", name: "Zero-G Halo", description: "Soar even higher into the starry sky!", type: "jump", price: 30, color: "#C49BFF", bonus: 22 },
        { id: "pet-mini-moon", name: "Floating Moon Buddy", description: "A tiny glowing moon that orbits right beside you!", type: "pet", price: 35, color: "#FFE066", shape: "ball" },
      ],
      minigames: {
        enabled: true,
        intermissionSeconds: 20,
        roundSeconds: 25,
        winReward: 20,
        participationReward: 5,
        rotation: ["StarShower", "ColorDrop"],
      },
    };
  }

  if (templateId === "forest-hangout") {
    const title = cleanTitle || "Cozy Forest Hangout";
    return {
      version: 1,
      game: {
        title,
        subtitle: "Explore a peaceful woodland park, chat with friends, and collect fireflies.",
        theme: "forest",
        clockTime: 15,
        gravity: 196.2,
      },
      player: {
        walkSpeed: 20,
        jumpPower: 55,
        starterCurrency: 30,
        trailEnabled: true,
        trailColor: "#45D483",
      },
      currency: {
        name: "Fireflies",
        emoji: "✨",
      },
      world: {
        hub: {
          size: 90,
          floorColor: "#E6FAEA",
          accentColor: "#45D483",
          welcomeSign: `Welcome to ${title}!`,
        },
        platforms: [
          { id: "treehouse-step-1", name: "Mossy Branch", position: [0, 6, -54], size: [14, 2, 12], color: "#45D483", motion: "static" },
          { id: "treehouse-step-2", name: "Leaf Swing", position: [0, 12, -72], size: [12, 2, 12], color: "#A3F7BF", motion: "moving", moveOffset: [10, 0, 0], moveSpeed: 1.1 },
          { id: "treehouse-deck", name: "Treehouse Deck", position: [0, 17, -94], size: [26, 3, 26], color: "#C2EABD", motion: "static" },
        ],
        bouncePads: [
          { id: "mushroom-bounce", name: "Bouncy Mushroom", position: [-20, 1.5, -14], size: [9, 1.5, 9], color: "#45D483", power: 100 },
        ],
        speedPads: [
          { id: "breeze-path", name: "Forest Breeze Path", position: [22, 1.2, -12], size: [8, 1, 14], color: "#FFE066", boostSpeed: 38, duration: 5 },
        ],
        collectibles: [
          { id: "fly-1", position: [-14, 5, -18], value: 5, color: "#FFE066", respawnSeconds: 10 },
          { id: "fly-2", position: [14, 5, -18], value: 5, color: "#FFE066", respawnSeconds: 10 },
          { id: "fly-3", position: [0, 11, -54], value: 10, color: "#A3F7BF", respawnSeconds: 12 },
          { id: "fly-4", position: [0, 22, -94], value: 25, color: "#FFE066", respawnSeconds: 18 },
        ],
        checkpoints: [
          { id: "forest-cp-1", name: "Garden Gate", order: 1, position: [0, 1.2, -32], color: "#45D483" },
          { id: "forest-cp-2", name: "Treehouse Deck", order: 2, position: [0, 19, -94], color: "#FFE066" },
        ],
        portals: [
          { id: "forest-portal-up", name: "To Treehouse", position: [-28, 5, 8], targetPosition: [0, 21, -94], color: "#45D483" },
          { id: "forest-portal-back", name: "Back to Meadow", position: [8, 22, -94], targetPosition: [0, 6, 8], color: "#FFE066" },
        ],
        npcs: [
          {
            id: "npc-fern",
            name: "Fern the Gardener",
            position: [12, 4, 12],
            shirtColor: "#45D483",
            accentColor: "#FFE066",
            lines: [
              `Hello! Welcome to ${title}!`,
              "Try the glowing green portal on the west side to visit the Treehouse Deck.",
              "You can adopt a Firefly Buddy in the Shop anytime!",
            ],
          },
          {
            id: "npc-moth",
            name: "Moth the Storyteller",
            position: [-12, 4, 14],
            shirtColor: "#9B72FF",
            accentColor: "#FFE066",
            lines: [
              "Shhh… if you listen closely, the trees are whispering new game ideas!",
              "You can add more friends, bounce pads, or secret portals whenever you like.",
            ],
          },
        ],
      },
      shop: [
        { id: "trail-firefly", name: "Firefly Sparkle Trail", description: "A warm emerald and gold trail of glowing sparks!", type: "trail", price: 15, color: "#45D483", secondaryColor: "#FFE066" },
        { id: "boost-leaf-runners", name: "Leaf Runner Boots", description: "Breeze around the forest effortlessly!", type: "speed", price: 20, color: "#A3F7BF", bonus: 12 },
        { id: "boost-frog-hop", name: "Treefrog Jump Charm", description: "Hop straight up into the canopy!", type: "jump", price: 25, color: "#45D483", bonus: 24 },
        { id: "pet-firefly-buddy", name: "Floating Firefly Buddy", description: "A friendly lantern-bright firefly that follows you!", type: "pet", price: 30, color: "#FFE066", shape: "ball" },
      ],
      minigames: {
        enabled: false,
        intermissionSeconds: 25,
        roundSeconds: 25,
        winReward: 15,
        participationReward: 5,
        rotation: ["StarShower", "ColorDrop"],
      },
    };
  }

  // Default: "party-plaza"
  const title = cleanTitle || "Emily's Party Plaza";
  return {
    version: 1,
    game: {
      title,
      subtitle: "Jump, collect stars, unlock pets, and play party minigames!",
      theme: "candy",
      clockTime: 14,
      gravity: 196.2,
    },
    player: {
      walkSpeed: 20,
      jumpPower: 56,
      starterCurrency: 25,
      trailEnabled: true,
      trailColor: "#FF6BD6",
    },
    currency: {
      name: "Stars",
      emoji: "⭐",
    },
    world: {
      hub: {
        size: 84,
        floorColor: "#FFF0FA",
        accentColor: "#FF6BD6",
        welcomeSign: `Welcome to ${title}!`,
      },
      platforms: [
        { id: "obby-step-1", name: "Cotton Candy Step", position: [0, 6, -54], size: [12, 2, 12], color: "#FF9CE3", motion: "static" },
        { id: "obby-step-2", name: "Sky Glider", position: [0, 11, -72], size: [12, 2, 10], color: "#7AE7FF", motion: "moving", moveOffset: [14, 0, 0], moveSpeed: 1.6 },
        { id: "obby-step-3", name: "Lemonade Spinner", position: [0, 16, -90], size: [14, 2, 14], color: "#FFE066", motion: "spinning", spinSpeed: 1.2 },
        { id: "obby-prize-island", name: "Starlight Lookout", position: [0, 20, -112], size: [22, 3, 22], color: "#C49BFF", motion: "static" },
      ],
      bouncePads: [
        { id: "plaza-bounce-west", name: "Mega Trampoline", position: [-24, 1.5, -14], size: [9, 1.5, 9], color: "#FF5EC4", power: 110 },
        { id: "obby-launch-pad", name: "Obby Launcher", position: [0, 1.5, -40], size: [8, 1.5, 8], color: "#5CE1E6", power: 82 },
      ],
      speedPads: [
        { id: "plaza-turbo-east", name: "Rainbow Dash Strip", position: [24, 1.2, -10], size: [8, 1, 14], color: "#5BFFB0", boostSpeed: 42, duration: 5 },
      ],
      collectibles: [
        { id: "star-plaza-1", position: [-14, 5, -18], value: 5, color: "#FFD93D", respawnSeconds: 10 },
        { id: "star-plaza-2", position: [14, 5, -18], value: 5, color: "#FFD93D", respawnSeconds: 10 },
        { id: "star-obby-1", position: [0, 11, -54], value: 10, color: "#FF9CE3", respawnSeconds: 12 },
        { id: "star-lookout-jackpot", position: [0, 26, -112], value: 25, color: "#FFE066", respawnSeconds: 20 },
      ],
      checkpoints: [
        { id: "checkpoint-start", name: "Plaza Start", order: 1, position: [0, 1.2, -32], color: "#7AE7FF" },
        { id: "checkpoint-lookout", name: "Starlight Lookout", order: 2, position: [0, 22, -112], color: "#C49BFF" },
      ],
      portals: [
        { id: "portal-lookout-return", name: "Back to Plaza", position: [7, 25, -112], targetPosition: [0, 6, 8], color: "#9B72FF" },
      ],
      npcs: [
        {
          id: "npc-pip",
          name: "Pip the Party Guide",
          position: [12, 4, 12],
          shirtColor: "#FF6BD6",
          accentColor: "#FFE066",
          lines: [
            `Hi! Welcome to ${title}!`,
            "Jump on the pink trampoline, try the sky obby, or open the Shop to adopt a Floating Buddy!",
            "Every few seconds a surprise Party Minigame starts right here on the plaza. Have fun!",
          ],
        },
      ],
    },
    shop: [
      { id: "trail-rainbow", name: "Sparkle Rainbow Trail", description: "Leaves a bright cotton-candy trail behind you as you run!", type: "trail", price: 15, color: "#FF6BD6", secondaryColor: "#5CE1E6" },
      { id: "boost-turbo-boots", name: "Turbo Sneakers", description: "Zoom around the plaza super fast!", type: "speed", price: 25, color: "#5BFFB0", bonus: 14 },
      { id: "boost-moon-crown", name: "Moon Jump Crown", description: "Bounce way higher onto sky islands!", type: "jump", price: 30, color: "#C49BFF", bonus: 26 },
      { id: "pet-star-buddy", name: "Floating Star Buddy", description: "A cute glowing star friend who floats right beside you!", type: "pet", price: 40, color: "#FFE066", shape: "star" },
    ],
    minigames: {
      enabled: true,
      intermissionSeconds: 18,
      roundSeconds: 25,
      winReward: 20,
      participationReward: 5,
      rotation: ["StarShower", "ColorDrop"],
    },
  };
}
