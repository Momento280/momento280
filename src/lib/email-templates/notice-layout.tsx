import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from "@react-email/components";

export interface NoticeEmailProps {
  nombre?: string;
  titulo?: string;
  texto?: string;
  enlace?: string;
  boton?: string;
}

/** Shared look of the notices sent to planners, couples and the team: navy header, gold rule, one button. */
export function NoticeEmail({ nombre, titulo = "Novedades en Momento280", texto, enlace, boton = "Ver en la plataforma" }: NoticeEmailProps) {
  return (
    <Html lang="es" dir="ltr">
      <Head />
      <Preview>{titulo}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={brand}>MOMENTO280</Text>
            <Text style={tagline}>Cartelería y papelería para bodas</Text>
          </Section>
          <Section style={goldRule} />
          <Section style={content}>
            <Text style={paragraph}>Hola{nombre?.trim() ? ` ${nombre.trim()}` : ""},</Text>
            <Text style={heading}>{titulo}</Text>
            {texto?.trim() && <Text style={paragraph}>{texto}</Text>}
            {enlace && (
              <Section style={actions}>
                <Button href={enlace} style={button}>
                  {boton}
                </Button>
              </Section>
            )}
          </Section>
          <Section style={footer}>
            <Text style={footerText}>
              Momento280 ·{" "}
              <Link href="https://www.momento280.com" style={footerLink}>
                www.momento280.com
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const NAVY = "#1a1a2e";
const sans = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const main = { backgroundColor: "#ffffff", fontFamily: sans, margin: "0", padding: "24px 0" };
const container = { maxWidth: "560px", margin: "0 auto", border: "1px solid #ececec" };
const header = { backgroundColor: NAVY, padding: "32px 36px 28px", textAlign: "center" as const };
const brand = { color: "#ffffff", fontSize: "22px", letterSpacing: "6px", fontWeight: 400, margin: "0" };
const tagline = { color: "#d9d9e3", fontSize: "12px", letterSpacing: "1.5px", margin: "8px 0 0" };
const goldRule = { backgroundColor: "#C9A96E", height: "3px", lineHeight: "3px", fontSize: "1px" };
const content = { padding: "32px 36px 12px" };
const paragraph = { color: "#2b2b2b", fontSize: "15px", lineHeight: "24px", margin: "0 0 18px" };
const heading = { color: NAVY, fontSize: "19px", lineHeight: "27px", fontWeight: 600, margin: "0 0 14px" };
const actions = { padding: "8px 0 18px" };
const button = { backgroundColor: NAVY, color: "#ffffff", fontSize: "14px", letterSpacing: "0.5px", padding: "13px 26px", borderRadius: "4px", textDecoration: "none" };
const footer = { borderTop: "1px solid #ececec", padding: "18px 36px" };
const footerText = { color: "#8a8a8a", fontSize: "12px", margin: "0", textAlign: "center" as const };
const footerLink = { color: "#8a8a8a", textDecoration: "underline" };
