import ChannelTabs from "@/components/ChannelTabs";

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/analytics/offline", label: "Offline" },
          { href: "/analytics/online", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
