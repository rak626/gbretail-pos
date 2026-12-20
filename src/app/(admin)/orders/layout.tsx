import ChannelTabs from "@/components/ChannelTabs";

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/orders/offline", label: "Offline" },
          { href: "/orders/online", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
