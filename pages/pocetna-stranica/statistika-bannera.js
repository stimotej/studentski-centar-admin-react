import {
  Alert,
  Button,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from "@mui/material";
import dayjs from "dayjs";
import React, { useMemo, useState } from "react";
import Header from "../../components/Header";
import Layout from "../../components/Layout";
import { useBannerStats } from "../../features/banner-stats";

// Stats keys used by the public site's homepage banner
// (studentski-centar-zagreb, src/components/ads/Banner.tsx). A key missing
// here is shown as it is.
const BANNER_NAMES = {
  "rba-young-free": "RBA Young&Free",
  "otp-paket-young": "OTP Paket Young",
  "zaba-m-student": "Zagrebačka banka m-student",
};

const DEVICE_NAMES = {
  mobile: "Mobitel (< 768 px)",
  tablet: "Tablet (768–1023 px)",
  desktop: "Računalo (≥ 1024 px)",
};
const DEVICE_ORDER = ["mobile", "tablet", "desktop"];

const DATE_FORMAT = "YYYY-MM-DD";

const PRESETS = [
  { label: "7 dana", days: 7 },
  { label: "30 dana", days: 30 },
  { label: "90 dana", days: 90 },
  { label: "12 mjeseci", days: 365 },
];

const bannerName = (key) => BANNER_NAMES[key] || key;
const number = (value) => Number(value || 0).toLocaleString("hr-HR");
const percent = (value) =>
  `${Number(value || 0).toLocaleString("hr-HR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} %`;

const lastDays = (days) => ({
  from: dayjs()
    .subtract(days - 1, "day")
    .format(DATE_FORMAT),
  to: dayjs().format(DATE_FORMAT),
});

// The first `textColumns` columns hold names and are left-aligned; the rest
// are numbers, right-aligned.
const StatsTable = ({ head, textColumns = 1, children }) => (
  <Paper className="overflow-auto">
    <Table size="small">
      <TableHead>
        <TableRow>
          {head.map((cell, index) => (
            <TableCell key={cell} align={index < textColumns ? "left" : "right"}>
              {cell}
            </TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>{children}</TableBody>
    </Table>
  </Paper>
);

const Section = ({ title, description, children }) => (
  <section className="mt-10">
    <h2 className="text-xl font-semibold">{title}</h2>
    {description && <p className="mt-1 mb-3 text-gray-600">{description}</p>}
    {!description && <div className="mb-3" />}
    {children}
  </section>
);

const StatistikaBannera = () => {
  const [range, setRange] = useState(() => lastDays(30));
  const { data, isInitialLoading, isError, isFetching, refetch } =
    useBannerStats(range);

  // The report lists each day x banner x event as its own row; one row per
  // day and banner reads far better.
  const daily = useMemo(() => {
    const rows = {};
    (data?.daily || []).forEach(({ day, banner, event, count }) => {
      const key = `${day}|${banner}`;
      rows[key] = rows[key] || { day, banner, view: 0, click: 0, close: 0 };
      rows[key][event] = count;
    });
    return Object.values(rows);
  }, [data]);

  const byDevice = useMemo(
    () =>
      [...(data?.by_device || [])].sort(
        (a, b) =>
          bannerName(a.banner).localeCompare(bannerName(b.banner)) ||
          DEVICE_ORDER.indexOf(a.device) - DEVICE_ORDER.indexOf(b.device),
      ),
    [data],
  );

  const totals = data?.totals || [];
  const sum = totals.reduce(
    (acc, row) => ({
      view: acc.view + row.view,
      click: acc.click + row.click,
      close: acc.close + row.close,
    }),
    { view: 0, click: 0, close: 0 },
  );

  return (
    <Layout>
      <Header title="Statistika bannera" />
      <div className="px-5 md:px-10 pb-10">
        <p className="max-w-3xl text-gray-600">
          Prikazi, klikovi i zatvaranja reklamnih bannera na naslovnici
          sczg.unizg.hr. Prikaz se broji kad je barem pola bannera vidljivo
          barem jednu sekundu. CTR je postotak prikaza nakon kojih je posjetitelj
          kliknuo na banner. Podaci se čuvaju 13 mjeseci.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <TextField
            type="date"
            size="small"
            label="Od"
            value={range.from}
            onChange={(e) =>
              e.target.value && setRange({ ...range, from: e.target.value })
            }
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            type="date"
            size="small"
            label="Do"
            value={range.to}
            onChange={(e) =>
              e.target.value && setRange({ ...range, to: e.target.value })
            }
            InputLabelProps={{ shrink: true }}
          />
          {PRESETS.map((preset) => (
            <Button
              key={preset.days}
              size="small"
              variant="outlined"
              onClick={() => setRange(lastDays(preset.days))}
            >
              {preset.label}
            </Button>
          ))}
          {isFetching && !isInitialLoading && <CircularProgress size={20} />}
        </div>

        {isInitialLoading ? (
          <div className="mt-10 flex justify-center">
            <CircularProgress />
          </div>
        ) : isError ? (
          <Alert
            severity="error"
            className="mt-6"
            action={
              <Button color="inherit" size="small" onClick={() => refetch()}>
                Pokušaj ponovno
              </Button>
            }
          >
            Statistiku nije moguće dohvatiti.
          </Alert>
        ) : totals.length === 0 ? (
          <Alert severity="info" className="mt-6">
            Nema zabilježenih događaja u odabranom razdoblju.
          </Alert>
        ) : (
          <>
            <Section title="Ukupno">
              <StatsTable
                head={["Banner", "Prikazi", "Klikovi", "CTR", "Zatvaranja"]}
              >
                {totals.map((row) => (
                  <TableRow key={row.banner}>
                    <TableCell>{bannerName(row.banner)}</TableCell>
                    <TableCell align="right">{number(row.view)}</TableCell>
                    <TableCell align="right">{number(row.click)}</TableCell>
                    <TableCell align="right">{percent(row.ctr)}</TableCell>
                    <TableCell align="right">{number(row.close)}</TableCell>
                  </TableRow>
                ))}
                {totals.length > 1 && (
                  <TableRow>
                    <TableCell className="!font-semibold">Svi banneri</TableCell>
                    <TableCell align="right" className="!font-semibold">
                      {number(sum.view)}
                    </TableCell>
                    <TableCell align="right" className="!font-semibold">
                      {number(sum.click)}
                    </TableCell>
                    <TableCell align="right" className="!font-semibold">
                      {percent(sum.view ? (sum.click / sum.view) * 100 : 0)}
                    </TableCell>
                    <TableCell align="right" className="!font-semibold">
                      {number(sum.close)}
                    </TableCell>
                  </TableRow>
                )}
              </StatsTable>
            </Section>

            <Section
              title="Po uređaju"
              description="Prema širini prozora preglednika."
            >
              <StatsTable
                textColumns={2}
                head={[
                  "Banner",
                  "Uređaj",
                  "Prikazi",
                  "Klikovi",
                  "CTR",
                  "Zatvaranja",
                ]}
              >
                {byDevice.map((row) => (
                  <TableRow key={`${row.banner}|${row.device}`}>
                    <TableCell>{bannerName(row.banner)}</TableCell>
                    <TableCell>
                      {DEVICE_NAMES[row.device] || row.device}
                    </TableCell>
                    <TableCell align="right">{number(row.view)}</TableCell>
                    <TableCell align="right">{number(row.click)}</TableCell>
                    <TableCell align="right">{percent(row.ctr)}</TableCell>
                    <TableCell align="right">{number(row.close)}</TableCell>
                  </TableRow>
                ))}
              </StatsTable>
            </Section>

            <Section title="Po danima">
              <StatsTable
                textColumns={2}
                head={["Dan", "Banner", "Prikazi", "Klikovi", "Zatvaranja"]}
              >
                {daily.map((row) => (
                  <TableRow key={`${row.day}|${row.banner}`}>
                    <TableCell>{dayjs(row.day).format("DD.MM.YYYY.")}</TableCell>
                    <TableCell>{bannerName(row.banner)}</TableCell>
                    <TableCell align="right">{number(row.view)}</TableCell>
                    <TableCell align="right">{number(row.click)}</TableCell>
                    <TableCell align="right">{number(row.close)}</TableCell>
                  </TableRow>
                ))}
              </StatsTable>
            </Section>
          </>
        )}
      </div>
    </Layout>
  );
};

export default StatistikaBannera;
