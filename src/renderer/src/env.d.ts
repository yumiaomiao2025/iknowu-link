import type { DeckBridge } from "../../shared/types";

declare global {
  interface Window {
    deck: DeckBridge;
  }
}

export {};
