export interface SeedShippingLine {
  name: string;
  scacCode: string;
  trackingUrl: string;
}

export const VIETNAM_SHIPPING_LINES: SeedShippingLine[] = [
  { name: "Maersk Line", scacCode: "MAEU", trackingUrl: "https://www.maersk.com/tracking/{ref}" },
  { name: "CMA CGM", scacCode: "CMDU", trackingUrl: "https://www.cma-cgm.com/ebusiness/tracking/search?SearchBy=Container&Reference={ref}" },
  { name: "MSC (Mediterranean Shipping Company)", scacCode: "MSCU", trackingUrl: "https://www.msc.com/en/track-a-shipment" },
  { name: "Hapag-Lloyd", scacCode: "HLCU", trackingUrl: "https://www.hapag-lloyd.com/en/online-business/track/track-by-booking-solution.html?booking={ref}" },
  { name: "ONE (Ocean Network Express)", scacCode: "ONEY", trackingUrl: "https://ecomm.one-line.com/one-ecom/manage-shipment/cargo-tracking" },
  { name: "Evergreen Line", scacCode: "EGLV", trackingUrl: "https://ct.shipmentlink.com/servlet/TDB1_CargoTracking.do" },
  { name: "COSCO Shipping Lines", scacCode: "COSU", trackingUrl: "https://elines.coscoshipping.com/ebusiness/cargoTracking" },
  { name: "Yang Ming Marine Transport", scacCode: "YMLU", trackingUrl: "https://www.yangming.com/e-service/Track_Trace/track_trace_cargo_tracking.aspx" },
  { name: "HMM (Hyundai Merchant Marine)", scacCode: "HDMU", trackingUrl: "https://www.hmm21.com/cms/business/ebiz/trackTrace/trackTrace/index.jsp" },
  { name: "ZIM Integrated Shipping Services", scacCode: "ZIMU", trackingUrl: "https://www.zim.com/tools/track-a-shipment" },
  { name: "PIL (Pacific International Lines)", scacCode: "PCIU", trackingUrl: "https://www.pilship.com/en-our-track-and-trace-pil-pacific-international-lines/120.html" },
  { name: "APL (American President Lines)", scacCode: "APLU", trackingUrl: "https://www.apl.com/ebusiness/tracking" },
  { name: "Wan Hai Lines", scacCode: "WHLC", trackingUrl: "https://www.wanhai.com/views/cargoTrack/CargoTrack.xhtml" },
  { name: "SITC Container Lines", scacCode: "SITU", trackingUrl: "https://ebusiness.sitcline.com/" },
  { name: "OOCL (Orient Overseas Container Line)", scacCode: "OOLU", trackingUrl: "https://www.oocl.com/eng/ourservices/eservices/cargotracking/Pages/cargotracking.aspx" },
  { name: "KMTC Line", scacCode: "KMTC", trackingUrl: "https://www.ekmtc.com/index.html#/cargo-tracking" },
  { name: "RCL (Regional Container Lines)", scacCode: "REGU", trackingUrl: "https://www.rclgroup.com/CargoTracking" },
  { name: "Sinotrans Container Lines", scacCode: "SINO", trackingUrl: "https://ebusiness.sinolines.com.cn/" },
  { name: "Sinokor", scacCode: "SKLU", trackingUrl: "http://ebiz.sinokor.co.kr/Tracking" },
];
