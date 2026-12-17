/* eslint-disable @typescript-eslint/no-explicit-any */
import castle from "@/assets/login-hero.jpg.asset.json";
import minutaGolpe from "@/assets/minuta-golpe-seco.jpg.asset.json";
import minutaAlgodon from "@/assets/minuta-papel-algodon.jpg.asset.json";
import ringForHer from "@/assets/ring-for-her.jpg.asset.json";
import seatingArco from "@/assets/seating-arco-antorcha.jpg.asset.json";
import seatingBandejas from "@/assets/seating-bandejas-plata.jpg.asset.json";
import seatingNiveles from "@/assets/seating-tres-niveles.jpg.asset.json";
import { newRow, type Row } from "./schema";
import type { DemoRole } from "./mode";

// The made-up data of the demo. Ids are fixed so every visit starts from the same picture;
// dates are placed around the day the visit starts.

/** A fixed id: `kind` names the table (4 hex digits), `n` the row. */
export const demoId = (kind: string, n = 1) =>
  `de300000-0000-4000-8000-${kind}${String(n).padStart(8, "0")}`;

export const DEMO_USERS: Record<DemoRole, { id: string; name: string; email: string }> = {
  admin: { id: demoId("0001", 1), name: "Admin Demo", email: "admin.demo@example.com" },
  planner: { id: demoId("0001", 2), name: "Planner Demo", email: "planner.demo@example.com" },
  cliente: { id: demoId("0001", 3), name: "Laura & Marc", email: "laura.marc@example.com" },
};
const CARLA_PAU = demoId("0001", 4);

export const DEMO_WEDDINGS = {
  lauraMarc: demoId("0002", 1),
  carlaPau: demoId("0002", 2),
  martaJordi: demoId("0002", 3),
};
const W = DEMO_WEDDINGS;

/** Stored path of each example file, and the photo of momento280.com it shows. */
const PHOTOS = {
  castle: castle.url,
  minutaGolpe: minutaGolpe.url,
  minutaAlgodon: minutaAlgodon.url,
  ringForHer: ringForHer.url,
  seatingArco: seatingArco.url,
  seatingBandejas: seatingBandejas.url,
  seatingNiveles: seatingNiveles.url,
};
type Photo = keyof typeof PHOTOS;
export const DEMO_FILES: Record<string, string> = {};
function file(folder: string, name: string, photo: Photo): string {
  const path = `${folder}/demo__${name}.jpg`;
  DEMO_FILES[path] = PHOTOS[photo];
  return path;
}

const FIRST = [
  "Laura", "Marc", "Carla", "Pau", "Marta", "Jordi", "Núria", "Albert", "Clara", "Sergi",
  "Elena", "Pol", "Anna", "Oriol", "Júlia", "David", "Paula", "Xavier", "Irene", "Guillem",
  "Sara", "Roger", "Alba", "Víctor", "Noa", "Joan", "Mireia", "Àlex", "Berta", "Ferran",
  "Lucía", "Hugo", "Carmen", "Daniel", "Aina", "Martí", "Olga", "Rubén", "Emma", "Nil",
];
const LAST = [
  "Vidal", "Serra", "Ferrer", "Puig", "Roca", "Soler", "Mas", "Pons", "Font", "Bosch",
  "Costa", "Riera", "Sala", "Vila", "Camps", "Prat", "Marín", "Rovira", "Casals", "Giménez",
  "Navarro", "Molina", "Torres", "Ortega", "Castro", "Rubio", "Gil", "Sanz", "Iglesias", "Cano",
];
const pick = <T,>(list: T[], i: number): T => list[i % list.length] as T;
const guestName = (i: number) =>
  `${pick(FIRST, i * 7 + 3)} ${pick(LAST, i * 11 + 1)} ${pick(LAST, i * 5 + 13)}`;

const ALLERGENS: [string, string][] = [
  ["Gluten", "🌾"], ["Lactosa", "🥛"], ["Frutos secos", "🌰"], ["Marisco", "🦐"], ["Huevo", "🥚"],
  ["Soja", "🫘"], ["Pescado", "🐟"], ["Apio", "🥬"], ["Mostaza", "🟡"], ["Sésamo", "⚪"],
  ["Sulfitos", "🍷"], ["Altramuces", "🌼"], ["Moluscos", "🦪"], ["Cacahuetes", "🥜"],
];

type Line = {
  name: string;
  category: string;
  quantity: number;
  price: number;
  description?: string;
  /** Internal cost: supplier (1-4), what is bought, units, unit price, unit, work hours. */
  cost?: [number, string, number, number, string, number];
};

/** Everything the demo starts with, as it would sit in the database. */
export function seedDemo(start: Date): Record<string, Row[]> {
  const db: Record<string, Row[]> = {};
  const add = (table: string, values: Row): Row => {
    const row = newRow(table, values);
    (db[table] ??= []).push(row);
    return row;
  };
  const at = (days: number, hour = 10) => {
    const d = new Date(start);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const day = (days: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + days);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  const { admin, planner, cliente } = DEMO_USERS;

  /* ---------- People ---------- */
  const people: [string, string, string, string, string][] = [
    [admin.id, admin.name, admin.email, "600 000 001", "admin"],
    [planner.id, planner.name, planner.email, "600 000 002", "planner"],
    [cliente.id, cliente.name, cliente.email, "600 000 003", "cliente"],
    [CARLA_PAU, "Carla & Pau", "carla.pau@example.com", "600 000 004", "cliente"],
  ];
  people.forEach(([id, full_name, email, phone, role], i) => {
    add("profiles", { id, full_name, email, phone, created_at: at(-200 + i) });
    add("user_roles", { id: demoId("0003", i + 1), user_id: id, role });
  });

  /* ---------- Studio (made up: the real details never reach the demo) ---------- */
  add("studio_settings", {
    legal_name: "Estudio Demo S.L.",
    nif: "B00000000",
    address: "Calle de Ejemplo 1, 08000 Barcelona",
    email: "hola@example.com",
    phone: "+34 600 000 000",
    iban: "ES00 0000 0000 0000 0000 0000",
  });
  add("cost_settings", {
    hour_rate: 60,
    default_hours: { welcome: 4, seating_plan: 6, minutas: 3, meseros: 2, senalizacion: 2, otros: 0 },
  });
  ALLERGENS.forEach(([name, icon], i) =>
    add("allergens", { id: demoId("0004", i + 1), name, icon, created_at: at(-300, i) }),
  );
  const allergen = (n: number) => demoId("0004", n);

  const templates: [string, string, string, string][] = [
    [
      "primer_contacto",
      "Primer contacto",
      "¡Hola [nombre]! Gracias por escribirnos",
      "Hola [nombre],\n\nGracias por contarnos vuestra boda del [fecha_boda]. Nos encantaría preparar la cartelería y el seating a vuestra medida.\n\n¿Os va bien una llamada esta semana?\n\nEquipo Demo",
    ],
    [
      "recordatorio",
      "Recordatorio",
      "¿Seguimos con vuestra boda, [nombre]?",
      "Hola [nombre],\n\nOs escribimos por si os quedó alguna duda sobre nuestra propuesta para el [fecha_boda].\n\nUn abrazo,\nEquipo Demo",
    ],
    [
      "presupuesto_enviado",
      "Presupuesto enviado",
      "Vuestro presupuesto, [nombre]",
      "Hola [nombre],\n\nOs hemos preparado el presupuesto para vuestra boda del [fecha_boda]. Para reservar la fecha se abona el 75 % del total.\n\nEquipo Demo",
    ],
  ];
  templates.forEach(([key, name, subject, body], i) =>
    add("email_templates", { id: demoId("0005", i + 1), key, name, subject, body }),
  );

  /* ---------- Suppliers and their prices ---------- */
  const suppliers: [string, string, string, string][] = [
    ["Fustería Demo", "carpinteria", "930 000 001", "fusteria@example.com"],
    ["Transportes Demo", "transporte", "930 000 002", "transportes@example.com"],
    ["Imprenta Demo", "imprenta", "930 000 003", "imprenta@example.com"],
    ["Marketing Demo", "otro", "930 000 004", "marketing@example.com"],
  ];
  suppliers.forEach(([name, type, phone, email], i) =>
    add("suppliers", { id: demoId("0006", i + 1), name, type, phone, email, created_at: at(-180, i) }),
  );
  const supplier = (n: number) => demoId("0006", n);
  const prices: [number, string, string, number, string, string][] = [
    [1, "Estructura de madera para welcome", "carpinteria", 85, "unidades", "Pino natural, 180 × 80 cm"],
    [1, "Arco de madera para seating", "carpinteria", 140, "unidades", "Desmontable en tres piezas"],
    [1, "Caballete de roble", "soportes", 38, "unidades", ""],
    [1, "Peana para meseros", "soportes", 2.4, "unidades", "Haya, ranura de 3 mm"],
    [1, "Tablero contrachapado 10 mm", "materiales", 22, "planchas", "244 × 122 cm"],
    [2, "Transporte Barcelona ciudad", "transporte", 60, "unidades", "Ida y vuelta, furgoneta"],
    [2, "Transporte provincia (hasta 100 km)", "transporte", 95, "unidades", ""],
    [2, "Hora de montaje con dos personas", "transporte", 45, "horas", ""],
    [2, "Recogida de material el día siguiente", "transporte", 55, "unidades", ""],
    [3, "Metacrilato transparente 3 mm", "metacrilato", 48, "planchas", "100 × 70 cm"],
    [3, "Metacrilato cortado para mesero", "metacrilato", 4.5, "unidades", "15 × 10 cm, canto pulido"],
    [3, "Vinilo de corte", "impresion", 18, "metros", "Blanco, dorado o negro"],
    [3, "Impresión de minutas en papel de algodón", "impresion", 1.1, "unidades", "A5, 300 g"],
    [3, "Sobres de papel verjurado", "sobres", 0.65, "unidades", "Marfil, 11 × 22 cm"],
    [3, "Números de mesa impresos", "impresion", 1.8, "unidades", "Cartulina 350 g"],
    [3, "Foam impreso 5 mm", "foam_lona", 32, "m2", ""],
    [4, "Diseño de monograma", "otros", 120, "unidades", "Dos propuestas y una revisión"],
    [4, "Adaptación de artes finales", "otros", 35, "horas", ""],
  ];
  prices.forEach(([s, product_name, category, unit_price, unit_label, description], i) =>
    add("supplier_prices", {
      id: demoId("0007", i + 1),
      supplier_id: supplier(s),
      product_name,
      category,
      unit_price,
      unit_label,
      description: description || null,
      valid_from: day(-60),
      created_at: at(-60, i),
    }),
  );

  /* ---------- Catalogue ---------- */
  const products: [string, string, number, Photo | null, string][] = [
    ["Welcome de metacrilato", "welcome", 180, null, "Con vinilo a color y caballete."],
    ["Welcome de madera", "welcome", 220, null, "Estructura de pino con rotulación."],
    ["Seating plan en arco", "seating_plan", 380, "seatingArco", "Arco de madera con las mesas colgadas."],
    ["Seating plan en bandejas de plata", "seating_plan", 320, "seatingBandejas", ""],
    ["Seating plan de tres niveles en tela", "seating_plan", 420, "seatingNiveles", ""],
    ["Minutas en papel de algodón", "minutas", 3.5, "minutaAlgodon", "Precio por unidad."],
    ["Minutas con golpe seco", "minutas", 4.2, "minutaGolpe", "Precio por unidad."],
    ["Meseros de metacrilato", "meseros", 14, null, "Con peana de madera."],
    ["Panel de barra «Ring for her»", "senalizacion", 140, "ringForHer", ""],
  ];
  products.forEach(([name, category, base_price, photo, description], i) =>
    add("products", {
      id: demoId("0008", i + 1),
      name,
      category,
      base_price,
      description: description || null,
      image_path: photo ? file("products", `producto-${i + 1}`, photo) : null,
      created_at: at(-170, i),
    }),
  );

  /* ---------- Leads ---------- */
  const leads: Row[] = [
    {
      contact_name: "Aina Ribas",
      email: "aina.ribas@example.com",
      phone: "611 000 001",
      source: "web",
      status: "nuevo",
      wedding_date: day(310),
      guests_estimate: 110,
      message: "Nos casamos el año que viene en el Empordà y buscamos welcome, seating y minutas.",
      created_at: at(-1),
    },
    {
      contact_name: "Berta y Quim",
      email: "berta.quim@example.com",
      phone: "611 000 002",
      source: "instagram",
      status: "presupuesto_enviado",
      wedding_date: day(240),
      guests_estimate: 140,
      message: "Vimos vuestro seating en arco y nos encantó. ¿Nos podéis pasar precios?",
      created_at: at(-9),
      last_contact_at: at(-2),
      internal_notes: "Quieren algo muy parecido al seating en arco.",
    },
    {
      contact_name: "Claudia Mora",
      email: "claudia.mora@example.com",
      phone: "611 000 003",
      source: "whatsapp",
      status: "esperando_respuesta",
      wedding_date: day(190),
      guests_estimate: 90,
      message: "Buscamos minutas y meseros para una boda íntima en Sitges.",
      created_at: at(-16),
      last_contact_at: at(-6),
      next_followup_at: at(1),
    },
    {
      contact_name: "Carla y Pau",
      email: "carla.pau@example.com",
      phone: "600 000 004",
      source: "planner",
      status: "aceptado",
      wedding_date: day(40),
      guests_estimate: 85,
      message: "Nos ha recomendado nuestra wedding planner. Queremos la cartelería completa.",
      created_at: at(-120),
      last_contact_at: at(-95),
    },
    {
      contact_name: "Dídac Estrada",
      email: "didac.estrada@example.com",
      phone: null,
      source: "email",
      status: "descartado",
      wedding_date: day(25),
      guests_estimate: 200,
      message: "¿Llegaríais a tiempo para una boda dentro de un mes?",
      created_at: at(-30),
      last_contact_at: at(-27),
      discard_reason: "Sin margen de tiempo para producir.",
    },
  ];
  leads.forEach((l, i) =>
    add("leads", {
      ...l,
      id: demoId("0009", i + 1),
      status_changed_at: l["last_contact_at"] ?? l["created_at"],
    }),
  );
  const lead = (n: number) => demoId("0009", n);
  const activities: [number, string, string, number][] = [
    [2, "llamada", "Primera llamada: boda de 140 invitados en una masía. Quieren propuesta cerrada.", -7],
    [2, "email", "Enviado el presupuesto con seating en arco, minutas y meseros.", -2],
    [3, "whatsapp", "Enviadas fotos de minutas con golpe seco.", -12],
    [3, "nota", "Dudan entre dos fechas; volver a escribir la semana que viene.", -6],
    [4, "reunion", "Reunión con la pareja y su planner. Aceptan el presupuesto.", -95],
    [5, "email", "Les explicamos que no llegamos a producir con un mes de margen.", -27],
  ];
  activities.forEach(([l, type, description, d], i) =>
    add("lead_activities", {
      id: demoId("000a", i + 1),
      lead_id: lead(l),
      type,
      description,
      occurred_at: at(d, 12),
      author_id: admin.id,
      author_name: admin.name,
    }),
  );

  /* ---------- Weddings ---------- */
  const lm = `weddings/${W.lauraMarc}`;
  const cp = `weddings/${W.carlaPau}`;
  const mj = `weddings/${W.martaJordi}`;
  add("weddings", {
    id: W.lauraMarc,
    name: "Boda Laura & Marc",
    wedding_date: day(75),
    guests: 120,
    venue: "Masía Demo, Sant Cugat del Vallès",
    planner_id: planner.id,
    status: "en_diseno",
    couple_photo_path: file(`${lm}/couple`, "laura-marc", "castle"),
    moodboard: [
      file(`${lm}/moodboard`, "referencia-seating", "seatingArco"),
      file(`${lm}/moodboard`, "referencia-minutas", "minutaAlgodon"),
      file(`${lm}/moodboard`, "referencia-barra", "ringForHer"),
    ],
    briefing: {
      style: "romantico",
      style_notes: "Tonos suaves, mucha vela y flor seca. Nada demasiado recargado.",
      palette: "Marfil, verde salvia y dorado envejecido",
      pieces: {
        welcome: { measures: "180 × 80 cm", support: "Caballete de madera" },
        seating: { format: "Arco con las mesas colgadas", tables: "12" },
        minutas: { guests: "120", languages: "Castellano y catalán" },
        meseros: {},
        bar: {},
      },
      files: [],
    },
    planner_notes: "A la pareja le gustaría ver dos opciones de welcome antes de decidir.",
    created_at: at(-40),
  });
  add("weddings", {
    id: W.carlaPau,
    name: "Boda Carla & Pau",
    wedding_date: day(40),
    guests: 85,
    venue: "Finca Demo, Sitges",
    planner_id: planner.id,
    lead_id: lead(4),
    status: "disenos_aprobados",
    couple_photo_path: file(`${cp}/couple`, "carla-pau", "seatingBandejas"),
    moodboard: [
      file(`${cp}/moodboard`, "referencia-bandejas", "seatingBandejas"),
      file(`${cp}/moodboard`, "referencia-golpe-seco", "minutaGolpe"),
    ],
    created_at: at(-95),
  });
  add("weddings", {
    id: W.martaJordi,
    name: "Boda Marta & Jordi",
    wedding_date: day(-45),
    guests: 150,
    venue: "Castillo Demo, Peralada",
    status: "entregado",
    moodboard: [file(`${mj}/moodboard`, "referencia-tres-niveles", "seatingNiveles")],
    created_at: at(-230),
  });
  add("wedding_clients", { wedding_id: W.lauraMarc, user_id: cliente.id });
  add("wedding_clients", { wedding_id: W.carlaPau, user_id: CARLA_PAU });
  add("wedding_notes", {
    wedding_id: W.lauraMarc,
    notes: "Pareja muy detallista. Presupuesto pendiente de cerrar el welcome.",
  });
  add("wedding_notes", {
    wedding_id: W.carlaPau,
    notes: "Señal del 75 % recibida. Producción reservada con la imprenta.",
  });
  add("wedding_notes", { wedding_id: W.martaJordi, notes: "Entregada sin incidencias." });

  /* ---------- Budgets ---------- */
  let itemN = 0;
  let costN = 0;
  const budget = (wedding: string, status: string, lines: Line[], extra: Row = {}) => {
    add("budgets", { wedding_id: wedding, status, ...extra });
    lines.forEach((l, i) => {
      const id = demoId("000b", ++itemN);
      add("budget_items", {
        id,
        wedding_id: wedding,
        name: l.name,
        description: l.description ?? null,
        category: l.category,
        quantity: l.quantity,
        unit_price: l.price,
        position: i + 1,
        created_at: at(-30, i),
      });
      if (!l.cost) return;
      const [s, description, quantity, unit_price, unit_label, work_hours] = l.cost;
      add("budget_item_costs", {
        id: demoId("000c", ++costN),
        budget_item_id: id,
        cost_type: "proveedor",
        description,
        supplier_id: supplier(s),
        quantity,
        unit_price,
        unit_label,
        work_hours,
        hour_rate: 60,
        created_at: at(-28, i),
      });
    });
  };
  budget(W.lauraMarc, "borrador", [
    { name: "Welcome de metacrilato", category: "welcome", quantity: 1, price: 180 },
    { name: "Seating plan en arco", category: "seating_plan", quantity: 1, price: 380 },
    { name: "Minutas en papel de algodón", category: "minutas", quantity: 120, price: 3.5 },
    { name: "Meseros de metacrilato", category: "meseros", quantity: 12, price: 14 },
    { name: "Números de mesa", category: "meseros", quantity: 12, price: 6 },
    { name: "Cartel de barra libre", category: "senalizacion", quantity: 1, price: 140 },
  ]);
  budget(
    W.carlaPau,
    "pagado_75",
    [
      { name: "Welcome de madera", category: "welcome", quantity: 1, price: 220,
        cost: [1, "Estructura de madera para welcome", 1, 85, "unidades", 4] },
      { name: "Seating plan en bandejas de plata", category: "seating_plan", quantity: 1, price: 320,
        cost: [3, "Vinilo de corte", 4, 18, "metros", 6] },
      { name: "Minutas con golpe seco", category: "minutas", quantity: 85, price: 4.2,
        cost: [3, "Impresión de minutas en papel de algodón", 85, 1.1, "unidades", 3] },
      { name: "Meseros de metacrilato", category: "meseros", quantity: 9, price: 14,
        cost: [3, "Metacrilato cortado para mesero", 9, 4.5, "unidades", 1] },
      { name: "Números de mesa", category: "meseros", quantity: 9, price: 6,
        cost: [3, "Números de mesa impresos", 9, 1.8, "unidades", 0] },
      { name: "Panel de barra", category: "senalizacion", quantity: 1, price: 140,
        cost: [1, "Tablero contrachapado 10 mm", 1, 22, "planchas", 1] },
      { name: "Transporte y montaje", category: "otros", quantity: 1, price: 180,
        cost: [2, "Transporte provincia (hasta 100 km)", 1, 95, "unidades", 0] },
    ],
    { sent_at: at(-90), accepted_at: at(-86), iva_included: true },
  );
  budget(
    W.martaJordi,
    "pagado_100",
    [
      { name: "Welcome de metacrilato", category: "welcome", quantity: 1, price: 180,
        cost: [3, "Metacrilato transparente 3 mm", 1, 48, "planchas", 4] },
      { name: "Seating plan de tres niveles en tela", category: "seating_plan", quantity: 1, price: 420,
        cost: [1, "Arco de madera para seating", 1, 140, "unidades", 6] },
      { name: "Minutas en papel de algodón", category: "minutas", quantity: 150, price: 3.5,
        cost: [3, "Impresión de minutas en papel de algodón", 150, 1.1, "unidades", 3] },
      { name: "Sobres para minutas", category: "minutas", quantity: 150, price: 1.2,
        cost: [3, "Sobres de papel verjurado", 150, 0.65, "unidades", 0] },
      { name: "Meseros de metacrilato", category: "meseros", quantity: 15, price: 14,
        cost: [3, "Metacrilato cortado para mesero", 15, 4.5, "unidades", 2] },
      { name: "Señalización de ceremonia", category: "senalizacion", quantity: 3, price: 45 },
      { name: "Panel de barra «Ring for her»", category: "senalizacion", quantity: 1, price: 140 },
      { name: "Transporte y montaje", category: "otros", quantity: 1, price: 240,
        cost: [2, "Transporte provincia (hasta 100 km)", 2, 95, "unidades", 0] },
    ],
    { sent_at: at(-220), accepted_at: at(-212), iva_included: true },
  );

  /* ---------- Invoices ---------- */
  const invoice = (n: number, wedding: string, client: string, issued: number, status: string, notes: string) => {
    const id = demoId("000d", n);
    const issuedAt = day(issued);
    add("invoices", {
      id,
      budget_id: wedding,
      invoice_number: `F${issuedAt.slice(2, 4)}${String(n).padStart(4, "0")}`,
      client_name: client,
      client_nif: `0000000${n}X`,
      client_address: "Calle de Ejemplo 12, 08000 Barcelona",
      issued_at: issuedAt,
      due_at: day(issued + 30),
      status,
      notes,
      iva_included: true,
      created_at: at(issued),
    });
    (db["budget_items"] ?? [])
      .filter((b) => b["wedding_id"] === wedding)
      .forEach((b, i) =>
        add("invoice_items", {
          id: demoId("000e", n * 100 + i),
          invoice_id: id,
          name: b["name"],
          description: b["description"],
          category: b["category"],
          quantity: b["quantity"],
          unit_price: b["unit_price"],
          position: i + 1,
        }),
      );
    add("wedding_billing", {
      wedding_id: wedding,
      client_name: client,
      client_nif: `0000000${n}X`,
      client_address: "Calle de Ejemplo 12, 08000 Barcelona",
    });
  };
  invoice(1, W.martaJordi, "Marta Soler Puig", -200, "pagada", "Pagada por transferencia.");
  invoice(2, W.carlaPau, "Carla Ferrer Vidal", -80, "emitida", "Señal del 75 % recibida; el resto, 15 días antes de la boda.");

  /* ---------- Designs ---------- */
  let designN = 0;
  const design = (
    wedding: string,
    folder: string,
    name: string,
    version: number,
    status: string,
    photo: Photo | null,
    d: number,
  ) => {
    const id = demoId("000f", ++designN);
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    add("designs", {
      id,
      wedding_id: wedding,
      name,
      version,
      status,
      created_by: admin.id,
      file_path: photo
        ? file(`${folder}/designs`, `${slug}-v${version}`, photo)
        : `${folder}/designs/demo__${slug}-v${version}.ai`,
      file_type: photo ? "image" : "ai",
      created_at: at(d),
    });
    return id;
  };
  design(W.lauraMarc, lm, "Welcome", 1, "propuesta", null, -6);
  const lmSeating1 = design(W.lauraMarc, lm, "Seating plan", 1, "cambios_solicitados", "seatingNiveles", -14);
  const lmSeating2 = design(W.lauraMarc, lm, "Seating plan", 2, "en_revision", "seatingArco", -4);
  design(W.lauraMarc, lm, "Minutas", 1, "propuesta", "minutaAlgodon", -3);
  design(W.carlaPau, cp, "Welcome", 1, "aprobado", null, -60);
  design(W.carlaPau, cp, "Seating plan", 1, "aprobado", "seatingBandejas", -55);
  design(W.carlaPau, cp, "Minutas", 1, "aprobado", "minutaGolpe", -50);
  design(W.carlaPau, cp, "Panel de barra", 1, "aprobado", "ringForHer", -48);
  design(W.martaJordi, mj, "Seating plan", 1, "aprobado", "seatingNiveles", -120);
  design(W.martaJordi, mj, "Minutas", 1, "aprobado", "minutaAlgodon", -115);
  design(W.martaJordi, mj, "Panel de barra", 1, "aprobado", "ringForHer", -110);
  const comments: [string, string, string, string, string, number][] = [
    [lmSeating1, W.lauraMarc, cliente.id, cliente.name, "cliente", -12],
    [lmSeating1, W.lauraMarc, admin.id, admin.name, "admin", -11],
    [lmSeating2, W.lauraMarc, planner.id, planner.name, "planner", -3],
  ];
  const bodies = [
    "Nos gusta mucho, pero preferimos el formato en arco que vimos en vuestra web.",
    "¡Hecho! Os preparamos una segunda versión en arco esta semana.",
    "La pareja lo revisa este fin de semana. A mí me parece perfecto.",
  ];
  comments.forEach(([design_id, wedding_id, author_id, author_name, author_role, d], i) =>
    add("design_comments", {
      id: demoId("0010", i + 1),
      design_id,
      wedding_id,
      author_id,
      author_name,
      author_role,
      body: bodies[i],
      created_at: at(d, 16),
    }),
  );
  add("design_modifications", {
    id: demoId("0011", 1),
    design_id: lmSeating1,
    wedding_id: W.lauraMarc,
    requested_by: cliente.id,
    requested_by_name: cliente.name,
    description: "Cambiar el formato de tres niveles por el arco con las mesas colgadas.",
    status: "completed",
    created_at: at(-12, 17),
    resolved_at: at(-4),
  });

  /* ---------- Timeline ---------- */
  let milestoneN = 0;
  const milestones = (wedding: string, weddingDay: number, done: boolean[], manual: [string, number, boolean][]) => {
    const auto: [string, number, string][] = [
      ["Recibir listado de invitados", 15, "guest_list"],
      ["Artes finales listos", 7, "final_art"],
      ["Entrega de material", 2, "delivery"],
    ];
    auto.forEach(([title, before, auto_key], i) =>
      add("milestones", {
        id: demoId("0012", ++milestoneN),
        wedding_id: wedding,
        title,
        due_date: day(weddingDay - before),
        auto_key,
        done: done[i] ?? false,
      }),
    );
    manual.forEach(([title, d, isDone]) =>
      add("milestones", {
        id: demoId("0012", ++milestoneN),
        wedding_id: wedding,
        title,
        due_date: day(d),
        done: isDone,
      }),
    );
  };
  milestones(W.lauraMarc, 75, [false, false, false], [
    ["Reunión de briefing con la planner", -35, true],
    ["Enviar primera propuesta de diseños", -14, true],
    ["Cerrar el presupuesto", 5, false],
  ]);
  milestones(W.carlaPau, 40, [true, true, true], [
    ["Cobro de la señal del 75 %", -80, true],
    ["Pedido a la imprenta", -20, true],
  ]);
  milestones(W.martaJordi, -45, [true, true, true], [["Recogida del material", -44, true]]);
  add("wedding_logistics", {
    wedding_id: W.carlaPau,
    setup_date: day(39),
    setup_time: "16:00:00",
    pickup_time: "11:00:00",
    address: "Finca Demo, camí de l'Exemple s/n, Sitges",
    notes: "Acceso por la puerta de servicio. Preguntar por el encargado de la finca.",
    updated_by: planner.id,
    updated_at: at(-5),
  });
  const orders: [string, number, string, string][] = [
    [W.carlaPau, 1, "recibido", "Estructura del welcome recogida."],
    [W.carlaPau, 3, "pedido", "Minutas y meseros en producción."],
    [W.carlaPau, 2, "pendiente", "Confirmar hora de carga la semana de la boda."],
    [W.martaJordi, 3, "recibido", ""],
  ];
  orders.forEach(([wedding_id, s, status, notes], i) =>
    add("wedding_suppliers", {
      id: demoId("0013", i + 1),
      wedding_id,
      supplier_id: supplier(s),
      status,
      notes: notes || null,
    }),
  );

  /* ---------- Guests ---------- */
  let guestN = 0;
  let tableN = 0;
  let menuN = 0;
  const seating = (wedding: string, total: number, perTable: number, withAllergies: boolean) => {
    const menus = ["Normal", "Vegetariano", "Vegano", "Celíaco", "Infantil"].map((name, i) => {
      const id = demoId("0014", ++menuN);
      add("wedding_menus", { id, wedding_id: wedding, name, position: i + 1, created_at: at(-60, i) });
      return id;
    });
    const tables: string[] = [];
    for (let t = 0; t < Math.ceil(total / perTable); t++) {
      const id = demoId("0015", ++tableN);
      add("seating_tables", { id, wedding_id: wedding, name: t === 0 ? "Mesa presidencial" : `Mesa ${t}`, position: t + 1 });
      tables.push(id);
    }
    for (let g = 0; g < total; g++) {
      const n = ++guestN;
      const menu = g % 17 === 4 ? 1 : g % 23 === 9 ? 2 : g % 29 === 6 ? 3 : g % 19 === 11 ? 4 : 0;
      const allergies: string[] = [];
      if (withAllergies) {
        if (g % 9 === 2) allergies.push(allergen(1));
        if (g % 11 === 5) allergies.push(allergen(2));
        if (g % 14 === 7) allergies.push(allergen(3));
        if (g % 21 === 3) allergies.push(allergen(4));
      }
      add("guests", {
        id: demoId("0016", n),
        wedding_id: wedding,
        table_id: tables[Math.floor(g / perTable)] ?? null,
        full_name: guestName(n),
        menu_id: menus[menu] ?? null,
        allergen_ids: menu === 3 && withAllergies && !allergies.includes(allergen(1)) ? [allergen(1), ...allergies] : allergies,
        allergies: withAllergies && g % 37 === 12 ? "Kiwi" : null,
        notes: g % 31 === 8 ? "Necesita trona" : null,
        created_at: at(-20, 9) .replace(":00.000Z", `:${String(g % 60).padStart(2, "0")}.${String(g).padStart(3, "0")}Z`),
      });
    }
    add("seating_changes", {
      id: demoId("0017", menuN),
      wedding_id: wedding,
      user_id: planner.id,
      user_name: planner.name,
      description: `Importó ${total} invitados desde un archivo`,
      created_at: at(-20, 9),
    });
  };
  seating(W.lauraMarc, 120, 10, false);
  seating(W.carlaPau, 85, 10, true);
  seating(W.martaJordi, 150, 10, true);

  /* ---------- Calendar ---------- */
  const person = (role: DemoRole) => ({
    user_id: DEMO_USERS[role].id,
    name: DEMO_USERS[role].name,
    email: DEMO_USERS[role].email,
    role,
  });
  const appointments: [string, string, number, number, string, string | null, DemoRole[]][] = [
    ["Reunión de diseño con Laura & Marc", "reunion_diseno", 3, 17, "Estudio", W.lauraMarc, ["planner", "cliente"]],
    ["Visita técnica a la finca", "visita_tecnica", 12, 11, "Finca Demo, Sitges", W.carlaPau, ["planner"]],
    ["Entrega de material", "entrega", 38, 9, "Finca Demo, Sitges", W.carlaPau, ["planner"]],
    ["Llamada con Imprenta Demo", "otro", 6, 12, "Teléfono", null, []],
  ];
  appointments.forEach(([title, appointment_type, d, hour, location, wedding_id, who], i) =>
    add("appointments", {
      id: demoId("0018", i + 1),
      title,
      appointment_type,
      start_at: at(d, hour),
      end_at: at(d, hour + 1),
      location,
      wedding_id,
      attendees: who.map(person),
      created_by: admin.id,
    }),
  );

  /* ---------- Prospects ---------- */
  const prospects: Row[] = [
    {
      contact_name: "Helena y Roc",
      contact_email: "helena.roc@example.com",
      contact_phone: "622 000 001",
      wedding_date: day(280),
      venue: "Mas Demo, Girona",
      guests: 130,
      source: "instagram",
      status: "nuevo",
      notes: "Nos escribieron por Instagram. Les gusta el seating de tres niveles.",
      created_at: at(-2),
    },
    {
      contact_name: "Íngrid Sala",
      contact_email: "ingrid.sala@example.com",
      contact_phone: "622 000 002",
      wedding_date: day(210),
      venue: "Hotel Demo, Barcelona",
      guests: 95,
      source: "referido",
      status: "presupuesto_enviado",
      sent_at: at(-6),
      notes: "Recomendada por una planner. Presupuesto enviado, aún no lo ha abierto.",
      created_at: at(-8),
    },
    {
      contact_name: "Judit y Biel",
      contact_email: "judit.biel@example.com",
      contact_phone: "622 000 003",
      wedding_date: day(160),
      venue: "Bodega Demo, Penedès",
      guests: 70,
      source: "web",
      status: "aceptado",
      sent_at: at(-20),
      budget_viewed_at: at(-19),
      accepted_at: at(-17),
      vat_percentage: 21,
      notes: "Aceptaron desde el enlace. Lista para convertir en boda.",
      created_at: at(-24),
    },
  ];
  prospects.forEach((p, i) =>
    add("prospects", {
      ...p,
      id: demoId("0019", i + 1),
      public_token: demoId("001a", i + 1),
      assigned_to: admin.id,
      status_changed_at: p["accepted_at"] ?? p["sent_at"] ?? p["created_at"],
    }),
  );
  const prospectLines: [number, string, string, number, number, boolean][] = [
    [1, "Welcome de metacrilato", "welcome", 1, 180, false],
    [1, "Seating plan de tres niveles en tela", "seating_plan", 1, 420, false],
    [1, "Minutas en papel de algodón", "minutas", 130, 3.5, false],
    [2, "Welcome de madera", "welcome", 1, 220, false],
    [2, "Seating plan en bandejas de plata", "seating_plan", 1, 320, false],
    [2, "Minutas con golpe seco", "minutas", 95, 4.2, false],
    [2, "Meseros de metacrilato", "meseros", 10, 14, false],
    [3, "Seating plan en arco", "seating_plan", 1, 380, false],
    [3, "Minutas en papel de algodón", "minutas", 70, 3.5, false],
    [3, "Meseros de metacrilato", "meseros", 7, 14, false],
    [3, "Panel de barra «Ring for her»", "senalizacion", 1, 140, true],
  ];
  prospectLines.forEach(([p, name, category, quantity, unit_price, rejected], i) =>
    add("prospect_budget_items", {
      id: demoId("001b", i + 1),
      prospect_id: demoId("0019", p),
      name,
      category,
      quantity,
      unit_price,
      rejected,
      position: i + 1,
      created_at: at(-8, i),
    }),
  );
  add("prospect_item_costs", {
    id: demoId("001c", 1),
    prospect_item_id: demoId("001b", 8),
    cost_type: "proveedor",
    description: "Arco de madera para seating",
    supplier_id: supplier(1),
    quantity: 1,
    unit_price: 140,
    unit_label: "unidades",
    work_hours: 6,
    hour_rate: 60,
  });

  /* ---------- Bell ---------- */
  const notices: [string, string, string, string, string, string, number, boolean][] = [
    [admin.id, "prospect_accepted", "Judit y Biel ha aceptado su presupuesto", "Lo ha aceptado desde el enlace público. Ya puedes convertirlo en boda.", "prospect", demoId("0019", 3), -17, true],
    [admin.id, "design_status", "Cambios solicitados en un diseño", "Laura & Marc · Seating plan v1 · Boda Laura & Marc", "wedding", W.lauraMarc, -12, true],
    [admin.id, "logistics_updated", "Transporte y montaje de Boda Carla & Pau", "Planner Demo ha actualizado los datos de montaje.", "wedding", W.carlaPau, -5, false],
    [admin.id, "lead_new", "Nuevo lead: Aina Ribas", "Ha escrito desde el formulario de la web.", "lead", lead(1), -1, false],
    [planner.id, "design_new", "Nueva versión de diseño en Boda Laura & Marc", "Seating plan v2 está lista para revisar.", "wedding", W.lauraMarc, -4, false],
    [planner.id, "budget_sent", "Presupuesto de Boda Carla & Pau enviado", "Ya podéis revisarlo en la plataforma.", "wedding", W.carlaPau, -90, true],
    [cliente.id, "design_new", "Nueva versión de diseño en Boda Laura & Marc", "Seating plan v2 está lista para revisar.", "wedding", W.lauraMarc, -4, false],
    [cliente.id, "design_new", "Nuevo diseño en Boda Laura & Marc", "Minutas v1 está lista para revisar.", "wedding", W.lauraMarc, -3, false],
  ];
  notices.forEach(([user_id, type, title, body, entity, entity_id, d, read], i) =>
    add("notifications", {
      id: demoId("001d", i + 1),
      user_id,
      type,
      title,
      body,
      entity,
      entity_id,
      read_at: read ? at(d + 1) : null,
      created_at: at(d, 13),
    }),
  );

  return db;
}
