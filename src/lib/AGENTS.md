# src/lib

- Prospect budget email: `sendProspectBudget` (admin only) reads the recipient from the prospect row, never from the browser. Why: nobody can mail the budget to an arbitrary address.
- Server-side PDFs call `buildBudgetPdf` with `jspdf/dist/jspdf.es.min.js`; when the PDF cannot be drawn or attached the email goes out with the link alone. Why: jsPDF's Node build does not run on the published server.
