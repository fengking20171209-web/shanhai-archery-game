const SHADOW_SALT = 'shanhai_buzhou_shadow_v110';
function fnv1aUint32(str) {
let h = 2166136261;
const s = String(str || '');
for (let i = 0; i < s.length; i += 1) {
h ^= s.charCodeAt(i);
h = Math.imul(h, 16777619);
}
return h >>> 0;
}
function murmur3Mix32(h) {
let x = h >>> 0;
x ^= x >>> 16;
x = Math.imul(x, 0x85ebca6b) >>> 0;
x ^= x >>> 13;
x = Math.imul(x, 0xc2b2ae35) >>> 0;
x ^= x >>> 16;
return x >>> 0;
}
function fnv1aHash32(str) {
return fnv1aUint32(str).toString(16).padStart(8, '0');
}
function fnv1aMurmur3Sig(str) {
const s = String(str || '');
const laneA = murmur3Mix32(fnv1aUint32(s));
const laneB = murmur3Mix32(fnv1aUint32(`${SHADOW_SALT}#${s.length}#${s}`));
return laneA.toString(16).padStart(8, '0') + laneB.toString(16).padStart(8, '0');
}
function normNonNegInt(val) {
const n = Number(val);
if (!Number.isFinite(n) || n <= 0) return 0;
return Math.floor(n);
}
function createMulberry32(seed, initialStep) {
let a = (Number(seed) >>> 0) || 1;
let step = 0;
function nextRand() {
a |= 0;
a = (a + 0x6D2B79F5) | 0;
let t = Math.imul(a ^ (a >>> 15), 1 | a);
t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
step += 1;
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const skip = normNonNegInt(initialStep);
for (let i = 0; i < skip; i += 1) {
nextRand();
}
nextRand.getStep = () => step;
return nextRand;
}
module.exports = {
fnv1aUint32,
murmur3Mix32,
fnv1aHash32,
fnv1aMurmur3Sig,
createMulberry32
};
