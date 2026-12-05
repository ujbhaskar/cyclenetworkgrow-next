"use client";

import { useState, type FormEvent } from "react";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Button from "react-bootstrap/Button";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import { MAX_QTY_PER_LINE, formatPrice, variantKey } from "@/lib/models/product";
import type { ItemOptionChoices, OrderItem, OrderItemEdit, ShopOrder } from "@/lib/models/order";

type Option = "color" | "size" | "sleeve";
const OPTIONS: { key: Option; label: string; list: keyof Omit<ItemOptionChoices, "soldOut"> }[] = [
  { key: "color", label: "Color", list: "colors" },
  { key: "size", label: "Size", list: "sizes" },
  { key: "sleeve", label: "Sleeve", list: "sleeves" },
];

// Corrects the quantity and options of a paid order's lines. Prices and the
// amount charged stay as they were. Remounted per order (see the `key` in
// OrdersTable) so the useState seed never goes stale.
export default function OrderItemsModal({
  order,
  choices,
  onClose,
  onSaved,
}: {
  order: ShopOrder | null;
  /** Product id -> its current options; a deleted product is missing. */
  choices: Record<string, ItemOptionChoices>;
  onClose: () => void;
  onSaved: (orderId: string, items: OrderItem[]) => void;
}) {
  const [lines, setLines] = useState<OrderItemEdit[]>(
    order?.items.map(({ qty, color, size, sleeve }) => ({ qty, color, size, sleeve })) ?? [],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (index: number, change: Partial<OrderItemEdit>) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...change } : line)));

  const newTotal = order ? order.items.reduce((sum, item, i) => sum + item.unitPrice * (lines[i]?.qty ?? item.qty), 0) : 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't save the items");
      onSaved(order.id, body.items);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the items");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal show={order !== null} onHide={onClose} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Edit items — {order?.orderNumber}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form onSubmit={handleSubmit}>
          <p className="text-muted small">
            Changes what&apos;s in this order — the rider sees it on their order page. Prices and the amount charged don&apos;t change.
          </p>
          {order?.items.map((item, index) => {
            const line = lines[index];
            const product = choices[item.productId];
            const soldOut = product?.soldOut.includes(variantKey(line));
            return (
              <div key={index} className="border rounded p-3 mb-3">
                <div className="fw-semibold mb-2">
                  {item.productTitle} <span className="text-muted fw-normal small">· {formatPrice(item.unitPrice)} each</span>
                </div>
                {!product && <p className="small text-warning-emphasis mb-2">This product was deleted, so only the quantity can be changed.</p>}
                <Row className="g-2">
                  <Col xs={6} md={3}>
                    <Form.Group>
                      <Form.Label className="small mb-1">Qty</Form.Label>
                      <Form.Control
                        size="sm"
                        type="number"
                        min={1}
                        max={MAX_QTY_PER_LINE}
                        value={line.qty}
                        onChange={(e) => set(index, { qty: Number(e.target.value) })}
                        required
                      />
                    </Form.Group>
                  </Col>
                  {OPTIONS.map(({ key, label, list }) => {
                    // The product's current list, plus the line's own value if the product has since dropped it.
                    const values = product?.[list] ?? [];
                    const original = item[key];
                    const listed = original && !values.includes(original) ? [original, ...values] : values;
                    if (listed.length === 0) return null;
                    return (
                      <Col key={key} xs={6} md={3}>
                        <Form.Group>
                          <Form.Label className="small mb-1">{label}</Form.Label>
                          <Form.Select
                            size="sm"
                            value={line[key] ?? ""}
                            onChange={(e) => set(index, { [key]: e.target.value || null })}
                            disabled={!product}
                            required={values.length > 0}
                          >
                            {values.length === 0 && <option value="">—</option>}
                            {listed.map((value) => (
                              <option key={value} value={value}>
                                {value}
                                {value === original && !values.includes(value) ? " (no longer offered)" : ""}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                    );
                  })}
                </Row>
                {soldOut && <p className="small text-warning-emphasis mt-2 mb-0">This combination is marked out of stock.</p>}
              </div>
            );
          })}

          {order && newTotal !== order.amount && (
            <p className="small text-warning-emphasis">
              Items now total {formatPrice(newTotal)}, but the buyer was charged {formatPrice(order.amount)}. The amount isn&apos;t
              changed — settle the difference with the buyer separately.
            </p>
          )}
          {error && <p className="text-danger small">{error}</p>}
          <div className="d-flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
            <Button type="button" variant="outline-secondary" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
}
