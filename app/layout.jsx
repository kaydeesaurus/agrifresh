export const metadata = {
  title: "AgriFresh",
  description: "Order produce directly from Leyte farms.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          maxWidth: "64rem",
          margin: "2rem auto",
          padding: "0 1rem",
          lineHeight: 1.5,
          color: "#1f2a1d",
        }}
      >
        {children}
      </body>
    </html>
  );
}
