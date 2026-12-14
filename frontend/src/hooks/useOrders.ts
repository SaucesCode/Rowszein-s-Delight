import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/hooks/useAuth";
import { queryScope } from "@/lib/managementQueryKeys";
import { can } from "@/lib/permissions";
import { orderService, type PlaceOrderPayload } from "@/services/order.service";
import type { OrderFilter } from "@/types/order.types";

const REFRESH = 60_000;

export function usePlaceOrder() {
  return useMutation({ mutationFn: (payload: PlaceOrderPayload) => orderService.place(payload) });
}

/** The customer's status page; rechecks on tab focus and gently polls while still waiting for confirmation. */
export function useOrderStatus(token: string) {
  return useQuery({
    queryKey: ["order-status", token],
    queryFn: ({ signal }) => orderService.status(token, signal),
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: query => (query.state.data?.status === "waiting" ? 30_000 : false),
  });
}

function useCanManage() {
  const auth = useMe();
  return { scope: queryScope(auth.data), allowed: can(auth.data, "orders.manage") };
}

export function useOrders(status: OrderFilter, page: number, q = "", deliveryDate = "") {
  const { scope, allowed } = useCanManage();
  return useQuery({
    queryKey: ["orders", scope, status, page, q, deliveryDate],
    queryFn: () => orderService.list({ status, page, q: q || undefined, delivery_date: deliveryDate || undefined }),
    enabled: allowed,
    refetchInterval: REFRESH,
    placeholderData: keepPreviousData,
  });
}

export function useOrderPrep(date: string) {
  const { scope, allowed } = useCanManage();
  return useQuery({
    queryKey: ["orders", scope, "prep", date],
    queryFn: () => orderService.prep(date),
    enabled: allowed && /^\d{4}-\d{2}-\d{2}$/.test(date),
    refetchInterval: REFRESH,
  });
}

/** How many orders are waiting, for the sidebar badge and the Home card. */
export function useWaitingCount() {
  const { scope, allowed } = useCanManage();
  return useQuery({
    queryKey: ["orders", scope, "waiting-count"],
    queryFn: () => orderService.list({ status: "waiting", page: 1 }),
    select: data => data.waiting_count,
    enabled: allowed,
    refetchInterval: REFRESH,
  });
}

export function useOrder(id: number) {
  const { scope, allowed } = useCanManage();
  return useQuery({ queryKey: ["orders", scope, "detail", id], queryFn: () => orderService.get(id), enabled: allowed && id > 0 });
}

export function useConfirmOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => orderService.confirm(id),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["sales"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["ingredients"] });
      void queryClient.invalidateQueries({ queryKey: ["partners"] });
    },
  });
}

export function useDeclineOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, message }: { id: number; message: string }) => orderService.decline(id, message),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}
