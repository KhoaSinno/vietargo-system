import React from "react";
import type { Metadata } from "next";
import { TrackingPortal } from "@/components/TrackingPortal";

export const metadata: Metadata = {
  title: "Tra cứu Vận đơn & Lịch tàu chạy | VietArgo Logistics",
  description:
    "Tra cứu trạng thái container theo Booking, B/L, Số Container và xem lịch tàu chạy từ Việt Nam của 19 hãng tàu lớn tại VietArgo.",
};

export default function TrackingPage() {
  return <TrackingPortal />;
}
