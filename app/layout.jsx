import "./globals.css";

export const metadata = {
  title: "AgriFresh — Fresh produce from Leyte farms",
  description:
    "Order vegetables, fruit and herbs directly from Leyte farms. Delivery or farm pickup, cash on delivery.",
};

export const viewport = {
  themeColor: "#1f4f26",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="site-body">{children}</body>
    </html>
  );
}
