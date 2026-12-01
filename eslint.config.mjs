import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextCoreWebVitals,
  {
    // Aturan baru dari eslint-config-next 16 (React Compiler) dijadikan peringatan,
    // sama seperti perilaku lint sebelumnya (hanya peringatan, tidak menggagalkan CI).
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  { ignores: [".next/**", "node_modules/**", "public/**"] },
];

export default config;
