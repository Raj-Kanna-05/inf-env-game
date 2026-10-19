// CHANGELOG
// v0.1 — Initial: WANDER, IDLE, FLEE, REST behavior functions for Phase 1 archetypes
// v0.2 — Phase 2: Collision awareness — NPCs blocked by solid tiles, slowed by water.
// v0.3 — Bug Fix: Remove double behaviorTimer subtraction from behaviorIdle and behaviorRest.
//         Scheduler owns timer decrement; behavior functions only set a NEW timer value on transition.
// v0.4 — Phase 4: Added GATHER and BUILD behaviors for the economy system.
// v0.5 — Bug Fix: Food GATHER now restores npc.hunger directly; other resources go to inventory.

import { type NPCState, type ActionType } from '../entities/NPC';
import { CHUNK_PX } from '../config/GameConfig';
import { distSq } from '../utils/CoordUtils';
import { Collision } from './CollisionSystem';

// ── Constants ─────────────────────────────────────────────────────────────────
/** Maximum wander radius from home chunk centre (world-px). */
const WANDER_RADIUS  = CHUNK_PX * 1.5;
/** Distance (world-px) at which the NPC counts as "arrived" at its target. */
const ARRIVE_DIST_SQ = 20 * 20;
/** Idle duration range (ms). */
const IDLE_MIN = 800;
const IDLE_MAX = 3000;
/** Wander move duration range (ms). */
const WANDER_MIN = 1500;
const WANDER_MAX = 5000;
/** Rest duration range (ms). */
const REST_MIN = 3000;
const REST_MAX = 8000;
/** Energy drain per second while wandering. */
const ENERGY_DRAIN = 4;
/** Energy recovery per second while resting. */
const ENERGY_REGEN = 12;

// ── Utility ───────────────────────────────────────────────────────────────────
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// ── Behaviour Functions ───────────────────────────────────────────────────────
// Each function mutates the NPCState in place and returns the new ActionType.
// They are pure from the world's perspective (no Phaser imports).

/**
 * WANDER — pick a random destination near home, move toward it.
 * When the NPC arrives, transitions to IDLE.
 */
export function behaviorWander(npc: NPCState, deltaSec: number): ActionType {
  // Has the NPC reached its target?
  if (distSq(npc.worldX, npc.worldY, npc.targetX, npc.targetY) < ARRIVE_DIST_SQ) {
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
    return 'IDLE';
  }

  // Move toward target.
  const dx = npc.targetX - npc.worldX;
  const dy = npc.targetY - npc.worldY;
  const len = Math.sqrt(dx * dx + dy * dy);

  // Apply terrain speed multiplier (water = 0.5x, solid = blocked).
  const speedMul = Collision.getSpeedMultiplier(npc.worldX, npc.worldY);
  npc.velocityX = (dx / len) * npc.speed * speedMul;
  npc.velocityY = (dy / len) * npc.speed * speedMul;

  const nextX = npc.worldX + npc.velocityX * deltaSec;
  const nextY = npc.worldY + npc.velocityY * deltaSec;

  // Only commit move if destination is not solid.
  if (!Collision.isSolid(nextX, nextY)) {
    npc.worldX = nextX;
    npc.worldY = nextY;
  } else {
    // Hit solid terrain — abandon this target and idle briefly.
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX * 0.5);
    return 'IDLE';
  }

  npc.energy = Math.max(0, npc.energy - ENERGY_DRAIN * deltaSec);
  if (npc.energy <= 0) {
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(REST_MIN, REST_MAX);
    return 'REST';
  }

  return 'WANDER';
}

/**
 * Pick a new random wander destination within WANDER_RADIUS of the home chunk centre.
 */
export function pickWanderDestination(npc: NPCState): void {
  const angle = Math.random() * Math.PI * 2;
  const dist  = Math.random() * WANDER_RADIUS;
  const homeCX = npc.homeChunkX * CHUNK_PX + CHUNK_PX / 2;
  const homeCY = npc.homeChunkY * CHUNK_PX + CHUNK_PX / 2;
  npc.targetX = homeCX + Math.cos(angle) * dist;
  npc.targetY = homeCY + Math.sin(angle) * dist;
  npc.behaviorTimer = rand(WANDER_MIN, WANDER_MAX);
}

/**
 * IDLE — stands still; when timer expires picks a new wander destination.
 * NOTE: The scheduler decrements behaviorTimer each frame — this function
 * must NOT subtract it again (that was the double-decrement bug).
 */
export function behaviorIdle(npc: NPCState): ActionType {
  npc.velocityX = 0;
  npc.velocityY = 0;

  if (npc.behaviorTimer <= 0) {
    pickWanderDestination(npc);
    return 'WANDER';
  }

  return 'IDLE';
}

/**
 * REST — NPC is exhausted; recovers energy then resumes wandering.
 * NOTE: Scheduler handles timer decrement; this function only resets it on transition.
 */
export function behaviorRest(npc: NPCState, deltaSec: number): ActionType {
  npc.velocityX = 0;
  npc.velocityY = 0;
  npc.energy = Math.min(100, npc.energy + ENERGY_REGEN * deltaSec);

  if (npc.behaviorTimer <= 0 && npc.energy > 40) {
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
    return 'IDLE';
  }

  return 'REST';
}

/**
 * FLEE — move away from a threat position.
 * @param threatX  World-px of the source of fear.
 * @param threatY  World-px of the source of fear.
 */
export function behaviorFlee(
  npc: NPCState,
  deltaSec: number,
  threatX: number,
  threatY: number,
): ActionType {
  const dx = npc.worldX - threatX;
  const dy = npc.worldY - threatY;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;

  // Flee at 1.6× normal speed, respecting terrain.
  const speedMul = Collision.getSpeedMultiplier(npc.worldX, npc.worldY);
  npc.velocityX = (dx / len) * npc.speed * 1.6 * speedMul;
  npc.velocityY = (dy / len) * npc.speed * 1.6 * speedMul;

  const nextX = npc.worldX + npc.velocityX * deltaSec;
  const nextY = npc.worldY + npc.velocityY * deltaSec;

  // If fleeing into solid terrain, try to slide along it.
  if (!Collision.isSolid(nextX, nextY)) {
    npc.worldX = nextX;
    npc.worldY = nextY;
  } else if (!Collision.isSolid(nextX, npc.worldY)) {
    npc.worldX = nextX; // slide horizontal
  } else if (!Collision.isSolid(npc.worldX, nextY)) {
    npc.worldY = nextY; // slide vertical
  }

  // If we've fled far enough, go to IDLE.
  if (distSq(npc.worldX, npc.worldY, threatX, threatY) > 400 * 400) {
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX * 0.5);
    return 'IDLE';
  }

  return 'FLEE';
}

/**
 * FOLLOW — move toward a target position (used by wanderers tracking others).
 */
export function behaviorFollow(
  npc: NPCState,
  deltaSec: number,
  followX: number,
  followY: number,
): ActionType {
  if (distSq(npc.worldX, npc.worldY, followX, followY) < 48 * 48) {
    // Close enough — idle briefly.
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
    return 'IDLE';
  }

  const dx = followX - npc.worldX;
  const dy = followY - npc.worldY;
  const len = Math.sqrt(dx * dx + dy * dy);
  npc.velocityX = (dx / len) * npc.speed * 0.8;
  npc.velocityY = (dy / len) * npc.speed * 0.8;
  npc.worldX += npc.velocityX * deltaSec;
  npc.worldY += npc.velocityY * deltaSec;

  return 'FOLLOW';
}

/**
 * GATHER — move to a resource node, wait out the timer, and add to inventory.
 */
export function behaviorGather(npc: NPCState, deltaSec: number): ActionType {
  if (distSq(npc.worldX, npc.worldY, npc.targetX, npc.targetY) < ARRIVE_DIST_SQ) {
    npc.velocityX = 0;
    npc.velocityY = 0;
    
    // Timer is decremented by the scheduler. Once it hits 0, gathering is complete.
    if (npc.behaviorTimer <= 0) {
      if (npc.targetResource === 'food') {
        // Food is consumed immediately to restore hunger (not stored in inventory).
        npc.hunger = Math.min(100, npc.hunger + 45);
      } else if (npc.targetResource) {
        npc.inventory[npc.targetResource] += Math.floor(rand(3, 6)); // 3-5 resources per trip
      }
      npc.targetResource = undefined;
      npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
      return 'IDLE'; // Will transition to walk back to capital on next AI tick
    }
    return 'GATHER';
  }

  // Pathfind to target
  const dx = npc.targetX - npc.worldX;
  const dy = npc.targetY - npc.worldY;
  const len = Math.sqrt(dx * dx + dy * dy);
  const speedMul = Collision.getSpeedMultiplier(npc.worldX, npc.worldY);
  npc.velocityX = (dx / len) * npc.speed * speedMul;
  npc.velocityY = (dy / len) * npc.speed * speedMul;
  
  const nextX = npc.worldX + npc.velocityX * deltaSec;
  const nextY = npc.worldY + npc.velocityY * deltaSec;
  
  if (!Collision.isSolid(nextX, nextY)) {
    npc.worldX = nextX;
    npc.worldY = nextY;
  } else {
    // Blocked - abort gathering
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
    return 'IDLE';
  }
  
  return 'GATHER';
}

/**
 * BUILD — move to a construction site, wait out the timer, and construct.
 */
export function behaviorBuild(npc: NPCState, deltaSec: number): ActionType {
  if (distSq(npc.worldX, npc.worldY, npc.targetX, npc.targetY) < ARRIVE_DIST_SQ) {
    npc.velocityX = 0;
    npc.velocityY = 0;
    
    if (npc.behaviorTimer <= 0) {
      npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
      // The BuildingSystem will detect the completed construction timer.
      return 'IDLE';
    }
    return 'BUILD';
  }

  const dx = npc.targetX - npc.worldX;
  const dy = npc.targetY - npc.worldY;
  const len = Math.sqrt(dx * dx + dy * dy);
  const speedMul = Collision.getSpeedMultiplier(npc.worldX, npc.worldY);
  npc.velocityX = (dx / len) * npc.speed * speedMul;
  npc.velocityY = (dy / len) * npc.speed * speedMul;
  
  const nextX = npc.worldX + npc.velocityX * deltaSec;
  const nextY = npc.worldY + npc.velocityY * deltaSec;

  if (!Collision.isSolid(nextX, nextY)) {
    npc.worldX = nextX;
    npc.worldY = nextY;
  } else {
    npc.velocityX = 0;
    npc.velocityY = 0;
    npc.behaviorTimer = rand(IDLE_MIN, IDLE_MAX);
    return 'IDLE';
  }
  
  return 'BUILD';
}
