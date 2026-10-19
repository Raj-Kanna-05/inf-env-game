// CHANGELOG
// v0.1 — Initial: Keyboard input state tracker (WASD + Arrow + Shift for sprint)
// v0.2 — Sprint D: Added C key to toggle ChroniclePanel (one-shot JustDown, like F3).

/** Snapshot of keyboard input state. Read-only for consumers. */
export interface InputState {
  left:      boolean;
  right:     boolean;
  up:        boolean;
  down:      boolean;
  sprint:    boolean;
  debug:     boolean;    // F3 key — toggles debug overlay
  chronicle: boolean;    // C key — toggles ChroniclePanel
  zoomIn:    boolean;    // + / = key
  zoomOut:   boolean;    // - key
}

// ── InputSystem ───────────────────────────────────────────────────────────────
export class InputSystem {
  private readonly keys: Phaser.Types.Input.Keyboard.CursorKeys;
  private readonly wasd: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  private readonly shift:        Phaser.Input.Keyboard.Key;
  private readonly f3:           Phaser.Input.Keyboard.Key;
  private readonly cKey:         Phaser.Input.Keyboard.Key;
  private readonly plusKey:      Phaser.Input.Keyboard.Key;
  private readonly equalsKey2:   Phaser.Input.Keyboard.Key;
  private readonly minusKey:     Phaser.Input.Keyboard.Key;

  /** Set to true for exactly one frame when F3 is pressed. */
  private _debugJustPressed     = false;
  /** Set to true for exactly one frame when C is pressed. */
  private _chronicleJustPressed = false;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    this.keys       = kb.createCursorKeys();
    this.shift      = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.f3         = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F3);
    this.cKey       = kb.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.plusKey    = kb.addKey(Phaser.Input.Keyboard.KeyCodes.PLUS);
    this.equalsKey2 = kb.addKey(187);
    this.minusKey   = kb.addKey(Phaser.Input.Keyboard.KeyCodes.MINUS);
    this.wasd       = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };

    // Prevent default browser behaviour for arrow keys (scrolling).
    scene.input.keyboard!.disableGlobalCapture();
  }

  /** Call once per frame BEFORE reading .state. */
  update(): void {
    this._debugJustPressed     = Phaser.Input.Keyboard.JustDown(this.f3);
    this._chronicleJustPressed = Phaser.Input.Keyboard.JustDown(this.cKey);
  }

  get state(): InputState {
    return {
      left:      this.keys.left.isDown  || this.wasd.A.isDown,
      right:     this.keys.right.isDown || this.wasd.D.isDown,
      up:        this.keys.up.isDown    || this.wasd.W.isDown,
      down:      this.keys.down.isDown  || this.wasd.S.isDown,
      sprint:    this.shift.isDown,
      debug:     this._debugJustPressed,
      chronicle: this._chronicleJustPressed,
      zoomIn:    this.plusKey.isDown || this.equalsKey2.isDown || (this.keys.up.isDown && this.shift.isDown),
      zoomOut:   this.minusKey.isDown,
    };
  }
}
