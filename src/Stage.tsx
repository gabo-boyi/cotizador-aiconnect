// The canvas of the scene. The 3D code loads after the page, which works without it: a browser with no WebGL gets a
// painted sky and the total as text.

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Quantities } from './scene/layout.ts';
import type { FreeArea, Salar } from './scene/salar.ts';

interface StageProps {
  quantities: Quantities;
  sign: string;
  night: boolean;
  // Counts the quotes created. The camera walks once around the office for each.
  laps: number;
  description: string;
  title: RefObject<HTMLElement | null>;
  dock: RefObject<HTMLElement | null>;
  chat: RefObject<HTMLElement | null>;
  onPictures: (pictures: Record<string, string>) => void;
}

function freeArea(canvas: HTMLElement, title: HTMLElement | null, dock: HTMLElement | null, chat: HTMLElement | null): FreeArea {
  const area = canvas.getBoundingClientRect();
  const panel = chat?.getBoundingClientRect();
  // On a narrow screen the chat stands under the scene and covers nothing.
  const beside = panel && panel.top < area.bottom - 80 && panel.left > area.left + area.width * 0.3;
  return {
    right: beside ? area.right - panel.left : 0,
    bottom: dock ? area.bottom - dock.getBoundingClientRect().top : 0,
    top: title ? title.getBoundingClientRect().bottom - area.top : 0,
  };
}

export function Stage({ quantities, sign, night, laps, description, title, dock, chat, onPictures }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [salar, setSalar] = useState<Salar | null>(null);
  const [failed, setFailed] = useState(false);
  const first = useRef({ night, onPictures });

  useEffect(() => {
    let scene: Salar | null = null;
    let gone = false;
    const fonts = document.fonts.load('800 64px "Unbounded"', 'Bs 0').catch(() => []);
    Promise.all([import('./scene/salar.ts'), fonts]).then(([module]) => {
      if (gone) {
        return;
      }
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      scene = new module.Salar(canvas.current!, { still, night: first.current.night });
      setSalar(scene);
      first.current.onPictures(module.photographFurniture());
    }).catch((error: unknown) => {
      console.warn('The 3D scene did not start.', error);
      setFailed(true);
    });
    return () => {
      gone = true;
      scene?.dispose();
      setSalar(null);
    };
  }, []);

  useEffect(() => {
    if (!salar) {
      return undefined;
    }
    const measure = () => salar.setFreeArea(freeArea(canvas.current!, title.current, dock.current, chat.current));
    const watcher = new ResizeObserver(measure);
    for (const element of [canvas.current, title.current, dock.current, chat.current]) {
      if (element) {
        watcher.observe(element);
      }
    }
    measure();
    return () => watcher.disconnect();
  }, [salar, title, dock, chat]);

  useEffect(() => salar?.show(quantities), [salar, quantities]);
  useEffect(() => salar?.write(sign), [salar, sign]);
  useEffect(() => salar?.setNight(night), [salar, night]);
  useEffect(() => {
    if (laps) {
      salar?.walkAround();
    }
  }, [salar, laps]);

  return (
    <>
      <canvas ref={canvas} className="scene" data-ready={Boolean(salar)} role="img" aria-label={description} />
      {failed && sign && <p className="flat-sign">{sign}</p>}
    </>
  );
}
