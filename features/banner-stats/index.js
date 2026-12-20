import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { SC_API } from "../../lib/wp";

/**
 * Homepage banner statistics from the public site (studentski-centar-zagreb).
 *
 * Read from `GET sc/v1/banner-stats?from=YYYY-MM-DD&to=YYYY-MM-DD`, added by
 * the "banner statistics" Code Snippet; any user who can edit posts may read
 * it. The report covers whole days in site time (Europe/Zagreb); events older
 * than 13 months are deleted by the snippet.
 *
 * Returns { from, to, totals, by_device, daily, recent }, where totals and
 * by_device rows carry view, click, close and ctr (clicks per view, percent).
 */
export const useBannerStats = ({ from, to }, options) =>
  useQuery(
    ["banner-stats", from, to],
    async () => {
      const response = await axios.get(`${SC_API}/banner-stats`, {
        params: { from, to, timestamp: Date.now() },
      });
      return response.data.data;
    },
    { keepPreviousData: true, ...options },
  );
