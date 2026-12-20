// Core gameplay constants and feel tuning
export const SWIPE_DELTA = 10;
export const ATTACK_SWIPE_DELTA = 12;
export const ARENA_WIDTH = 15;
export const ARENA_DEPTH = 15;
export const MAX_ENEMIES = 20;
export const MAX_SPHERE_ENEMIES = 2;

// Player & combat
export const PLAYER_SIZE = 0.8;
export const PLAYER_RADIUS = PLAYER_SIZE * 0.38;
export const PLAYER_HEALTH = 3;
export const PLAYER_DAMAGE = 10;
export const PLAYER_DEATH_DURATION = 1.5;
export const PLAYER_INVINCIBILITY_DURATION = 0.45;
export const PLAYER_ROTATION_SPEED = 16;

// Dash kinematics (smooth acceleration-to-glide curve with chainable tail)
export const DASH_DISTANCE = 3.5;
export const DASH_DURATION = 0.19;
export const DASH_CANCEL_RATIO = 0.72; // Can chain next dash/attack/shield smoothly in final ~28%
export const DASH_IFRAME_RATIO = 0.72;
export const DASH_REFINE_WINDOW = 0.038; // Refine initial swipe angle over first 38ms
export const DASH_EXIT_SPEED = 3.5; // Residual glide speed handed off to friction
export const DASH_SPEED = 50; // Kept for debug overlay / legacy reference

// Attack lunge & sword swing
export const ATTACK_DISTANCE = 4.2;
export const ATTACK_LUNGE_DURATION = 0.16;
export const ATTACK_EXIT_SPEED = 3.0;
export const ATTACK_SPEED = 100; // Kept for debug overlay / legacy reference
export const SWORD_LENGTH = 2.15;
export const SWORD_ARC_DURATION = 0.2;
export const SWORD_START_ANGLE = (-2.05 * Math.PI) / 3;
export const SWORD_END_ANGLE = Math.PI * 0.55;
export const SWORD_CANCEL_RATIO = 0.72; // Can dash/shield cancel final ~28% of swing
export const ATTACK_COOLDOWN = 0.0;
export const HARD_ATTACK_DAMAGE_MULTIPLIER = 1.6;
export const HARD_ATTACK_COOLDOWN_MULTIPLIER = 1.0;
export const HARD_ATTACK_SCALE_MULTIPLIER = 1.3;
export const SHOTGUN_DISTANCE = 6.5;
export const SHOTGUN_SPEED_MULTIPLIER = 1.65;
export const SHOTGUN_AMMO = 10;

// Gesture timing & input buffer
export const HOLD_DURATION_MS = 150;
export const LONG_HOLD_DURATION_MS = 520;
export const INPUT_BUFFER_DURATION = 0.16;

// Energy / Stamina (fast tactical rhythm like Bleak Sword)
export const PLAYER_MAX_ENERGY = 100;
export const ENERGY_COST_ATTACK = 25;
export const ENERGY_COST_HARD_ATTACK = 55;
export const ENERGY_COST_SHOTGUN = 25;
export const ENERGY_COST_SHIELD = 35;
export const ENERGY_REGEN_RATE = 44; // ~0.57s per attack after regen delay
export const ENERGY_REGEN_DELAY = 0.32;
export const PARRY_ENERGY_REWARD = 30;
export const KILL_ENERGY_REWARD = 15;

// Shield & Parry
export const SHIELD_DURATION = 0.38;
export const SHIELD_RADIUS = PLAYER_SIZE * 1.65;
export const SHIELD_STUN_DURATION = 1.8;
export const REFLECTED_BULLET_SPEED_MULTIPLIER = 2.6;

// Enemies
export const CONE_ENEMY_HEALTH = 14;
export const CONE_ENEMY_HEIGHT = PLAYER_SIZE * 2.0;
export const SPHERE_ENEMY_HEALTH = 25;
export const HEALTH_BAR_WIDTH = 1.4;
export const HEALTH_BAR_HEIGHT = 0.14;
export const HEALTH_BAR_VISIBILITY_DURATION = 2.2;
export const ENEMY_SPEED = 1.6;
export const ENEMY_ATTACK_CHARGE_TIME = 1.05;
export const ENEMY_PRE_FIRE_TIME = 0.22;
export const ENEMY_SPAWN_DURATION = 0.35;
export const ENEMY_HIT_FLASH_DURATION = 0.09;
export const ENEMY_KNOCKBACK_NORMAL = 8.5;
export const ENEMY_KNOCKBACK_HARD = 15.0;
export const ENEMY_KNOCKBACK_DAMPING = 12.0;
export const SPHERE_ENEMY_WANDER_SPEED = 2.0;
export const SPHERE_ENEMY_DASH_SPEED = 18.5;
export const SPHERE_ENEMY_CHARGE_TIME = 0.65;
export const SPHERE_ENEMY_MIN_ACTION_INTERVAL = 1.6;

// Projectiles
export const BULLET_SPEED = 8.5;
export const BULLET_SIZE = 0.22;

// Particles, splatters & game feel (hitstop + camera shake)
export const TRAIL_PARTICLE_COUNT = 60;
export const TRAIL_PARTICLE_LIFETIME = 0.32;
export const EXPLOSION_PARTICLE_COUNT = 80;
export const PARTICLES_PER_EXPLOSION = 18;
export const EXPLOSION_PARTICLE_LIFETIME = 0.65;
export const EXPLOSION_SPEED = 9.5;
export const SPLATTER_COUNT = 60;
export const SPLATTER_LIFETIME = -1;
export const HITSTOP_NORMAL = 0.024;
export const HITSTOP_HARD = 0.042;
export const HITSTOP_KILL = 0.045;
export const HITSTOP_PARRY = 0.04;
export const HITSTOP_PLAYER_HIT = 0.065;
export const SCREEN_SHAKE_DURATION = 0.14;
export const SCREEN_SHAKE_INTENSITY = 0.22;
export const SCREEN_SHAKE_INTENSITY_HARD = 0.5;
export const ARENA_BORDER_FLASH_DURATION = 0.4;
export const CAMERA_SMOOTHING = 7.5;
export const DASH_GHOST_COUNT = 8;
export const DASH_GHOST_LIFETIME = 0.16;
export const PLAYER_FRICTION_DAMPING = 15.0;
