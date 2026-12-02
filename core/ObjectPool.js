/**
 * 通用零 GC 对象池：预分配飞箭、受击粒子、伤害飘字、通天光柱实例
 * update/render 帧循环内严禁 new 大对象，全部通过 acquire/release 复用
 */
class ObjectPool {
  constructor(factoryFn, resetFn, initialCapacity) {
    this._factory = factoryFn;
    this._reset = resetFn || ((obj) => obj);
    this._free = [];
    this._active = [];

    const cap = Math.max(4, initialCapacity || 16);
    for (let i = 0; i < cap; i += 1) {
      const item = this._factory();
      item._inUse = false;
      this._free.push(item);
    }
  }

  acquire() {
    let item = null;
    if (this._free.length > 0) {
      item = this._free.pop();
    } else {
      item = this._factory();
    }
    this._reset(item);
    item._inUse = true;
    this._active.push(item);
    return item;
  }

  releaseAt(activeIndex) {
    if (activeIndex < 0 || activeIndex >= this._active.length) return;
    const item = this._active[activeIndex];
    item._inUse = false;
    const lastIdx = this._active.length - 1;
    if (activeIndex !== lastIdx) {
      this._active[activeIndex] = this._active[lastIdx];
    }
    this._active.pop();
    this._free.push(item);
  }

  release(item) {
    const idx = this._active.indexOf(item);
    if (idx !== -1) {
      this.releaseAt(idx);
    }
  }

  releaseAll() {
    while (this._active.length > 0) {
      const item = this._active.pop();
      item._inUse = false;
      this._free.push(item);
    }
  }

  getActiveList() {
    return this._active;
  }

  activeCount() {
    return this._active.length;
  }
}

function createHuntingPools() {
  const arrowPool = new ObjectPool(
    () => ({
      startX: 0,
      startY: 0,
      rawTargetX: 0,
      rawTargetY: 0,
      targetX: 0,
      targetY: 0,
      curX: 0,
      curY: 0,
      prevX: 0,
      prevY: 0,
      elapsed: 0,
      duration: 0.25,
      chargeRatio: 1,
      arcHeight: 40,
      gravityDrop: 12,
      windDrift: 0,
      scale: 1,
      angle: -Math.PI / 2,
      isArmorPierce: false,
      resolved: false
    }),
    (a) => {
      a.elapsed = 0;
      a.resolved = false;
      a.isArmorPierce = false;
      a.scale = 1;
    },
    24
  );

  const particlePool = new ObjectPool(
    () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      alpha: 1,
      life: 0,
      maxLife: 0.45,
      color: '#ffcf70',
      kind: 'spark'
    }),
    (p) => {
      p.life = 0;
      p.alpha = 1;
      p.kind = 'spark';
    },
    96
  );

  const floatTextPool = new ObjectPool(
    () => ({
      x: 0,
      y: 0,
      vy: -42,
      text: '',
      subText: '',
      color: '#ffffff',
      fontSize: 16,
      life: 0,
      maxLife: 0.85,
      isCrit: false,
      style: ''
    }),
    (t) => {
      t.life = 0;
      t.subText = '';
      t.isCrit = false;
      t.style = '';
    },
    32
  );

  const skyBeamPool = new ObjectPool(
    () => ({
      id: '',
      x: 0,
      y: 0,
      rarity: 'legendary',
      itemData: null,
      label: '',
      spawnTime: 0,
      age: 0,
      pulsePhase: 0,
      collected: false,
      collecting: false,
      collectAnim: 0
    }),
    (b) => {
      b.age = 0;
      b.collected = false;
      b.collecting = false;
      b.collectAnim = 0;
      b.itemData = null;
    },
    12
  );

  // 幕次环境微粒子池（同屏硬上限 24 颗，零 GC，供青丘流萤 / 昆仑冰晶 / 通天塔暗红余烬复用）
  const ambientPool = new ObjectPool(
    () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2.5,
      alpha: 0.7,
      phase: 0,
      kind: 'firefly'
    }),
    (p) => {
      p.alpha = 0.7;
      p.phase = 0;
    },
    24
  );

  return {
    arrowPool,
    particlePool,
    floatTextPool,
    skyBeamPool,
    ambientPool
  };
}

module.exports = {
  ObjectPool,
  createHuntingPools
};
