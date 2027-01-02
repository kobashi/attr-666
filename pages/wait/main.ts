import { mountManaStir } from "../../src/game/mana-stir";
import { playCharge, stopCharge } from "../../src/game/charge-deck.js";
import "./wait.css";

const veil = document.querySelector(".gachaVeil") as HTMLElement;
const well = document.querySelector(".manaWell") as HTMLElement;
const label = document.querySelector(".gachaVeil p") as HTMLElement;
const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const again = document.querySelector("#again") as HTMLButtonElement;
const duration = 20000;
let level = 0.06;
let full = false;
let started = performance.now();
let deck = false;

mountManaStir(canvas, {
  isFull: () => full,
  levelOf: () => level,
});

function arm() {
  if (deck) return;
  deck = true;
  playCharge(true);
}

function restart() {
  started = performance.now();
  full = false;
  level = 0.06;
  stopCharge();
  deck = false;
  arm();
}

function frame(now: number) {
  const t = Math.min(1, (now - started) / duration);
  level = 0.06 + t * 0.94;
  full = t >= 1;
  well.style.setProperty("--pour", String(full ? 1 : level));
  veil.classList.toggle("full", full);
  label.textContent = full ? "完了" : "マナを集めています";
  requestAnimationFrame(frame);
}

window.addEventListener("pointerdown", arm);
again.addEventListener("pointerdown", (event) => {
  event.stopPropagation();
  restart();
});
requestAnimationFrame(frame);
