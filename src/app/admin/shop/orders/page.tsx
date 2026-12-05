import { requireRole } from "@/lib/auth/dal";
import { listAllOrders, syncOrderPayment } from "@/lib/shop-orders";
import { orderViewUrl } from "@/lib/shop-notifications";
import { listAllProducts } from "@/lib/products";
import { variantKey } from "@/lib/models/product";
import type { ItemOptionChoices } from "@/lib/models/order";
import OrdersTable from "@/components/admin/OrdersTable";

export default async function AdminShopOrdersPage() {
  await requireRole("admin");
  // Unpaid orders are re-checked with Razorpay so the list is never stale.
  const orders = await Promise.all((await listAllOrders()).map(syncOrderPayment));

  // Each buyer's order link, so an admin can copy and send it. Admin-only page:
  // a guest's link carries the secret that opens their order.
  const links = Object.fromEntries(await Promise.all(orders.map(async (o) => [o.id, await orderViewUrl(o)] as const)));

  // What each product's order lines can be switched to when an admin edits them.
  const products = await listAllProducts();
  const choices: Record<string, ItemOptionChoices> = Object.fromEntries(
    products.map((p) => [
      p.id,
      { colors: p.colors, sizes: p.sizes, sleeves: p.sleeves.map((s) => s.name), soldOut: p.soldOut.map(variantKey) },
    ]),
  );

  return <OrdersTable orders={orders} links={links} choices={choices} />;
}
