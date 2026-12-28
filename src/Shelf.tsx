// The catalog as a shelf. Each step of a counter drops a piece on the salt or sends one back to the sky.

import { useRef } from 'react';
import { PRODUCTS } from '../shared/catalog.ts';
import type { Product } from '../shared/catalog.ts';
import { formatBs } from '../shared/money.ts';
import type { Quantities } from './scene/layout.ts';

interface CounterProps {
  product: Product;
  quantity: number;
  onChange: (quantity: number) => void;
}

function Counter({ product, quantity, onChange }: CounterProps) {
  const set = (next: number) => onChange(Math.max(0, Math.min(product.stock, Math.trunc(next) || 0)));
  if (!quantity) {
    return <button type="button" className="add" aria-label={`Agregar ${product.name}`} onClick={() => set(1)}>Agregar</button>;
  }
  return (
    <div className="counter" role="group" aria-label={`Cantidad de ${product.name}`}>
      <button type="button" aria-label="Quitar una unidad" onClick={() => set(quantity - 1)}>−</button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={product.stock}
        aria-label="Unidades"
        value={quantity}
        onFocus={(event) => event.target.select()}
        onChange={(event) => set(event.target.valueAsNumber)}
      />
      <button type="button" aria-label="Agregar una unidad" disabled={quantity >= product.stock} onClick={() => set(quantity + 1)}>+</button>
    </div>
  );
}

interface ShelfProps {
  quantities: Quantities;
  pictures: Record<string, string>;
  onChange: (sku: string, quantity: number) => void;
}

export function Shelf({ quantities, pictures, onChange }: ShelfProps) {
  const list = useRef<HTMLUListElement>(null);
  const slide = (direction: number) => {
    list.current?.scrollBy({ left: direction * list.current.clientWidth * 0.75, behavior: 'smooth' });
  };
  return (
    <div className="shelf">
      <button type="button" className="slide" aria-label="Productos anteriores" onClick={() => slide(-1)}>‹</button>
      <ul ref={list}>
        {PRODUCTS.map((product) => {
          const quantity = quantities[product.sku] ?? 0;
          return (
            <li key={product.sku} data-chosen={quantity > 0} title={`${product.description} ${product.stock} en stock.`}>
              <div className="picture">
                {pictures[product.sku] && <img src={pictures[product.sku]} alt="" width="112" height="112" draggable={false} />}
              </div>
              <h3>{product.name}</h3>
              <p>{formatBs(product.priceCents)}</p>
              <Counter product={product} quantity={quantity} onChange={(next) => onChange(product.sku, next)} />
            </li>
          );
        })}
      </ul>
      <button type="button" className="slide" aria-label="Más productos" onClick={() => slide(1)}>›</button>
    </div>
  );
}
