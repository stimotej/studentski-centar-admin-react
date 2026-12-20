import {
  Alert,
  Button,
  Collapse,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import dayjs from "dayjs";
import React, { useMemo, useState } from "react";
import {
  MdArrowDownward,
  MdArrowUpward,
  MdExpandLess,
  MdExpandMore,
} from "react-icons/md";
import Header from "../../components/Header";
import Layout from "../../components/Layout";
import LineChart from "../../components/BannerStats/LineChart";
import { useBannerStats } from "../../features/banner-stats";

// Stats keys used by the public site's homepage banner
// (studentski-centar-zagreb, src/components/ads/Banner.tsx). A key missing
// here is shown as it is.
const BANNER_NAMES = {
  "rba-young-free": "RBA Young&Free",
  "otp-paket-young": "OTP Paket Young",
  "zaba-m-student": "Zagrebačka banka m-student",
};

// Assigned in order of views, so the biggest banner always gets the first.
const BANNER_COLORS = ["#2563eb", "#ea580c", "#16a34a", "#9333ea", "#db2777", "#0891b2"];

const DEVICES = [
  { key: "mobile", label: "Mobitel", color: "#2563eb" },
  { key: "tablet", label: "Tablet", color: "#93c5fd" },
  { key: "desktop", label: "Računalo", color: "#1e3a8a" },
];

const PRESETS = [
  { key: "7", label: "7 dana", days: 7 },
  { key: "30", label: "30 dana", days: 30 },
  { key: "90", label: "90 dana", days: 90 },
  { key: "365", label: "12 mjeseci", days: 365 },
];

const METRICS = [
  { key: "view", label: "Prikazi" },
  { key: "click", label: "Klikovi" },
  { key: "ctr", label: "CTR" },
];

const DATE_FORMAT = "YYYY-MM-DD";

const bannerName = (key) => BANNER_NAMES[key] || key;
const number = (value) => Math.round(value || 0).toLocaleString("hr-HR");
const percent = (value, digits = 2) =>
  `${Number(value || 0).toLocaleString("hr-HR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} %`;
const ctrOf = ({ view, click }) => (view > 0 ? (click / view) * 100 : 0);

const lastDays = (days) => ({
  from: dayjs()
    .subtract(days - 1, "day")
    .format(DATE_FORMAT),
  to: dayjs().format(DATE_FORMAT),
});

// The same number of days, ending the day before `range` starts.
const previousRange = ({ from, to }) => {
  const length = dayjs(to).diff(dayjs(from), "day") + 1;
  return {
    from: dayjs(from).subtract(length, "day").format(DATE_FORMAT),
    to: dayjs(from).subtract(1, "day").format(DATE_FORMAT),
  };
};

const daysBetween = ({ from, to }) => {
  const days = [];
  for (let d = dayjs(from); !d.isAfter(dayjs(to)) && days.length < 400; d = d.add(1, "day")) {
    days.push(d.format(DATE_FORMAT));
  }
  return days;
};

const sumOf = (rows) =>
  rows.reduce(
    (acc, row) => ({
      view: acc.view + row.view,
      click: acc.click + row.click,
      close: acc.close + row.close,
    }),
    { view: 0, click: 0, close: 0 },
  );

/** Change against the previous period, or nothing when there is no baseline. */
const Delta = ({ current, previous, points, neutral }) => {
  if (previous === undefined || previous === null) return null;
  if (!points && previous === 0) return null;

  const change = points ? current - previous : ((current - previous) / previous) * 100;
  const up = change > 0;
  const flat = Math.abs(change) < 0.005;
  const color = flat || neutral ? "text-gray-500" : up ? "text-green-600" : "text-red-600";
  const Arrow = up ? MdArrowUpward : MdArrowDownward;
  const value = points
    ? `${Math.abs(change).toLocaleString("hr-HR", { maximumFractionDigits: 2 })} p.b.`
    : percent(Math.abs(change), 0);

  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm">
      <span className={`flex items-center gap-0.5 whitespace-nowrap font-medium ${color}`}>
        {!flat && <Arrow size={16} />}
        {flat ? "bez promjene" : value}
      </span>
      <span className="whitespace-nowrap text-xs text-gray-400">
        vs. prethodno razdoblje
      </span>
    </span>
  );
};

const KpiCard = ({ label, value, hint, children }) => (
  <Paper className="flex flex-col gap-1 p-5" variant="outlined">
    <span className="text-sm text-gray-500">{label}</span>
    <span className="text-3xl font-semibold tabular-nums">{value}</span>
    {hint && <span className="text-xs text-gray-400">{hint}</span>}
    {children}
  </Paper>
);

const DeviceBar = ({ rows }) => {
  const views = DEVICES.map((d) => ({
    ...d,
    view: rows.find((r) => r.device === d.key)?.view || 0,
  }));
  const total = views.reduce((acc, d) => acc + d.view, 0);
  if (!total) return null;

  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-gray-100">
        {views.map((d) =>
          d.view ? (
            <div
              key={d.key}
              style={{ width: `${(d.view / total) * 100}%`, background: d.color }}
              title={`${d.label}: ${number(d.view)} prikaza`}
            />
          ) : null,
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {views.map((d) => (
          <span key={d.key} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: d.color }}
            />
            {d.label} {percent((d.view / total) * 100, 0)}
          </span>
        ))}
      </div>
    </div>
  );
};

const BannerCard = ({ row, color, devices }) => (
  <Paper variant="outlined" className="flex flex-col gap-4 p-5">
    <div className="flex items-center gap-2">
      <span className="inline-block h-3 w-3 rounded-full" style={{ background: color }} />
      <h3 className="text-lg font-semibold">{bannerName(row.banner)}</h3>
    </div>
    <div className="grid grid-cols-4 gap-2">
      {[
        ["Prikazi", number(row.view)],
        ["Klikovi", number(row.click)],
        ["CTR", percent(row.ctr)],
        ["Zatvaranja", number(row.close)],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-col">
          <span className="text-xl font-semibold tabular-nums">{value}</span>
          <span className="text-xs text-gray-500">{label}</span>
        </div>
      ))}
    </div>
    <DeviceBar rows={devices} />
  </Paper>
);

const LoadingState = () => (
  <div className="mt-6 flex flex-col gap-6">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} variant="rounded" height={112} />
      ))}
    </div>
    <Skeleton variant="rounded" height={320} />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Skeleton variant="rounded" height={170} />
      <Skeleton variant="rounded" height={170} />
    </div>
  </div>
);

const StatistikaBannera = () => {
  const [preset, setPreset] = useState("30");
  const [range, setRange] = useState(() => lastDays(30));
  const [metric, setMetric] = useState("view");
  const [showDaily, setShowDaily] = useState(false);

  const { data, isInitialLoading, isError, isFetching, refetch } = useBannerStats(range);
  const { data: previous } = useBannerStats(previousRange(range));

  const choosePreset = (key) => {
    if (!key) return;
    setPreset(key);
    setRange(lastDays(PRESETS.find((p) => p.key === key).days));
  };

  const setDate = (field) => (event) => {
    if (!event.target.value) return;
    setPreset(null);
    setRange((current) => ({ ...current, [field]: event.target.value }));
  };

  const totals = useMemo(
    () => [...(data?.totals || [])].sort((a, b) => b.view - a.view),
    [data],
  );
  const colors = useMemo(
    () =>
      Object.fromEntries(
        totals.map((row, i) => [row.banner, BANNER_COLORS[i % BANNER_COLORS.length]]),
      ),
    [totals],
  );

  const sum = sumOf(totals);
  const previousSum = previous ? sumOf(previous.totals || []) : null;

  // One row per day and banner, with every event as a column.
  const dailyRows = useMemo(() => {
    const rows = {};
    (data?.daily || []).forEach(({ day, banner, event, count }) => {
      const key = `${day}|${banner}`;
      rows[key] = rows[key] || { day, banner, view: 0, click: 0, close: 0 };
      rows[key][event] = count;
    });
    return Object.values(rows);
  }, [data]);

  // Every day of the range, so days without events plot as zero instead of
  // being skipped.
  const days = useMemo(() => daysBetween(range), [range]);
  const chartSeries = useMemo(() => {
    const byKey = Object.fromEntries(dailyRows.map((r) => [`${r.day}|${r.banner}`, r]));
    return totals.map((row) => ({
      key: row.banner,
      label: bannerName(row.banner),
      color: colors[row.banner],
      // A day without a single view means the banner was not running (not yet
      // or no longer): leave a gap rather than plot a misleading zero.
      values: days.map((day) => {
        const counts = byKey[`${day}|${row.banner}`];
        if (!counts?.view) return null;
        return metric === "ctr" ? ctrOf(counts) : counts[metric];
      }),
    }));
  }, [dailyRows, totals, colors, days, metric]);

  const rangeLabel = `${dayjs(range.from).format("D. M. YYYY.")} – ${dayjs(range.to).format("D. M. YYYY.")}`;

  return (
    <Layout>
      <Header title="Statistika bannera" />
      <div className="px-5 md:px-10 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ToggleButtonGroup
            size="small"
            color="primary"
            exclusive
            value={preset}
            onChange={(_, key) => choosePreset(key)}
          >
            {PRESETS.map((p) => (
              <ToggleButton key={p.key} value={p.key} className="!px-4 !normal-case">
                {p.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <div className="flex items-center gap-2">
            <TextField
              type="date"
              size="small"
              label="Od"
              value={range.from}
              onChange={setDate("from")}
              InputLabelProps={{ shrink: true }}
            />
            <span className="text-gray-400">–</span>
            <TextField
              type="date"
              size="small"
              label="Do"
              value={range.to}
              onChange={setDate("to")}
              InputLabelProps={{ shrink: true }}
            />
          </div>
        </div>

        {isInitialLoading ? (
          <LoadingState />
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
          <Paper variant="outlined" className="mt-6 p-10 text-center text-gray-500">
            Nema zabilježenih prikaza ni klikova za razdoblje {rangeLabel}
          </Paper>
        ) : (
          <div className={`mt-6 flex flex-col gap-6 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard label="Prikazi" value={number(sum.view)} hint="barem pola bannera vidljivo barem 1 s">
                <Delta current={sum.view} previous={previousSum?.view} />
              </KpiCard>
              <KpiCard label="Klikovi" value={number(sum.click)}>
                <Delta current={sum.click} previous={previousSum?.click} />
              </KpiCard>
              <KpiCard label="CTR" value={percent(ctrOf(sum))} hint="klikovi / prikazi">
                <Delta
                  points
                  current={ctrOf(sum)}
                  previous={previousSum?.view ? ctrOf(previousSum) : undefined}
                />
              </KpiCard>
              <KpiCard label="Zatvaranja" value={number(sum.close)} hint="posjetitelj je zatvorio banner">
                <Delta neutral current={sum.close} previous={previousSum?.close} />
              </KpiCard>
            </div>

            <Paper variant="outlined" className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Po danima</h2>
                  <span className="text-sm text-gray-500">{rangeLabel}</span>
                </div>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={metric}
                  onChange={(_, key) => key && setMetric(key)}
                >
                  {METRICS.map((m) => (
                    <ToggleButton key={m.key} value={m.key} className="!px-3 !normal-case">
                      {m.label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              </div>
              <LineChart
                days={days}
                series={chartSeries}
                format={metric === "ctr" ? (v) => percent(v, 1) : number}
              />
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600">
                {chartSeries.map((s) => (
                  <span key={s.key} className="flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                    {s.label}
                  </span>
                ))}
              </div>
            </Paper>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {totals.map((row) => (
                <BannerCard
                  key={row.banner}
                  row={row}
                  color={colors[row.banner]}
                  devices={(data.by_device || []).filter((d) => d.banner === row.banner)}
                />
              ))}
            </div>

            <div>
              <Button
                onClick={() => setShowDaily((v) => !v)}
                endIcon={showDaily ? <MdExpandLess /> : <MdExpandMore />}
                className="!normal-case"
              >
                {showDaily ? "Sakrij tablicu po danima" : "Prikaži tablicu po danima"}
              </Button>
              <Collapse in={showDaily} unmountOnExit>
                <Paper variant="outlined" className="mt-2 overflow-auto">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Dan</TableCell>
                        <TableCell>Banner</TableCell>
                        <TableCell align="right">Prikazi</TableCell>
                        <TableCell align="right">Klikovi</TableCell>
                        <TableCell align="right">CTR</TableCell>
                        <TableCell align="right">Zatvaranja</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {dailyRows.map((row) => (
                        <TableRow key={`${row.day}|${row.banner}`}>
                          <TableCell>{dayjs(row.day).format("D. M. YYYY.")}</TableCell>
                          <TableCell>{bannerName(row.banner)}</TableCell>
                          <TableCell align="right">{number(row.view)}</TableCell>
                          <TableCell align="right">{number(row.click)}</TableCell>
                          <TableCell align="right">{percent(ctrOf(row))}</TableCell>
                          <TableCell align="right">{number(row.close)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Paper>
              </Collapse>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default StatistikaBannera;
