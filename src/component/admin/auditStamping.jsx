import { format } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import DatePicker from "react-datepicker";
import Select from "react-select";
import Datatable from "../../datatable/Datatable";
import { getAuditStampingList, getUserManagerList } from "../../service/admin.service";

const ALL_USERS = "ALL";
const ALL_OPTION = { value: ALL_USERS, label: "All Employees" };
const DEFAULT_RANGE_DAYS = 30;

const RANGES = [
  { label: "Today", days: 0 },
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
];

const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
};

const safeFormat = (value, pattern) => {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "-" : format(d, pattern);
};

// Backend sends: "L" = logged out, null = no logout recorded, anything else = session expired
const getStatus = (logoutType) => (logoutType == null ? "N/A" : logoutType === "L" ? "Logout" : "Session Expired");

const AuditStampingList = () => {
  const today = new Date();

  const roleName = localStorage.getItem("roleName");
  const loginId = localStorage.getItem("loginId");
  const isAdmin = roleName === "ROLE_ADMIN";

  const [selectedUser, setSelectedUser] = useState(null);
  const [userList, setUserList] = useState([]);
  const [auditStampList, setAuditStampList] = useState([]);
  const [fromDate, setFromDate] = useState(daysAgo(DEFAULT_RANGE_DAYS));
  const [toDate, setToDate] = useState(today);
  const [range, setRange] = useState(DEFAULT_RANGE_DAYS); // highlighted quick range, null = custom dates
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);

  const isAll = selectedUser?.value === ALL_USERS;

  /* ---- users: admin -> All Employees by default, others -> self ---- */
  useEffect(() => {
    let cancelled = false;
    const fetchUsers = async () => {
      try {
        const userManagerList = await getUserManagerList();
        const allUsers = Array.isArray(userManagerList?.data) ? userManagerList.data : [];

        const filteredData = isAdmin
          ? allUsers
          : allUsers.filter((u) => String(u.loginId) === String(loginId));

        const options = filteredData.map((u) => ({
          value: u.username,
          label: u.employeeName ? `${u.username} (${u.employeeName})` : u.username,
          name: u.employeeName,
        }));
        if (cancelled) return;

        setUserList(isAdmin ? [ALL_OPTION, ...options] : options);
        setSelectedUser(isAdmin ? ALL_OPTION : options[0] || null);
      } catch (error) {
        console.error("Error fetching user list:", error);
      }
    };
    fetchUsers();
    return () => { cancelled = true; };
  }, [isAdmin, loginId]);

  /* ---- audit data ---- */
  useEffect(() => {
    if (!selectedUser || !fromDate || !toDate) return;
    let cancelled = false;
    setLoading(true);
    getAuditStampingList(
      selectedUser.value,
      format(new Date(fromDate), "yyyy-MM-dd"),
      format(new Date(toDate), "yyyy-MM-dd")
    )
      .then((data) => { if (!cancelled) setAuditStampList(Array.isArray(data) ? data : []); })
      .catch((err) => {
        console.error("Failed to fetch audit data", err);
        if (!cancelled) setAuditStampList([]);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedUser, fromDate, toDate]);

  /* ---- counts ---- */
  const counts = useMemo(() => {
    const c = { total: auditStampList.length, Logout: 0, "Session Expired": 0, "N/A": 0 };
    auditStampList.forEach((r) => { c[getStatus(r.logoutType)]++; });
    return { ...c, users: new Set(auditStampList.map((r) => r.username)).size };
  }, [auditStampList]);

  const tiles = [
    { key: "ALL", label: "Total logins", value: counts.total, color: "primary" },
    ...(isAll ? [{ key: "USERS", label: "Users", value: counts.users, color: "info", static: true }] : []),
    { key: "Logout", label: "Logged out", value: counts.Logout, color: "success" },
    { key: "Session Expired", label: "Session expired", value: counts["Session Expired"], color: "warning" },
    { key: "N/A", label: "No logout", value: counts["N/A"], color: "danger" },
  ];

  /* ---- table ---- */
  const nameByUsername = useMemo(() => {
    const m = {};
    userList.forEach((u) => { if (u.name) m[u.value] = u.name; });
    return m;
  }, [userList]);

  const columns = useMemo(() => {
    const col = (name, key, width, sortable = false) => ({
      name, selector: (row) => row[key], sortable, align: "text-start", width,
    });
    return isAll
      ? [
        col("SN", "sn", "5%", true),
        col("User", "user", "25%", true),
        col("Login Date", "loginDate", "20%", true),
        col("IP Address", "ipAddress", "15%"),
        col("Logout Type", "logoutType", "15%"),
        col("Logout Date", "logoutDateTime", "20%"),
      ]
      : [
        col("SN", "sn", "5%", true),
        col("Login Date", "loginDate", "25%", true),
        col("IP Address", "ipAddress", "25%"),
        col("Logout Type", "logoutType", "20%"),
        col("Logout Date", "logoutDateTime", "25%"),
      ];
  }, [isAll]);

  const mappedData = useMemo(() => {
    const visible = statusFilter === "ALL"
      ? auditStampList
      : auditStampList.filter((r) => getStatus(r.logoutType) === statusFilter);

    return visible.map((item, index) => ({
      sn: index + 1,
      user: item.username ? `${nameByUsername[item.username] || item.username} (${item.username})` : "-",
      loginDate: safeFormat(item.loginDatetime, "dd-MM-yyyy hh:mm:ss a"),
      ipAddress: item.ipAddress || "-",
      logoutType: item.logoutType == null ? "N/A" : item.logoutType === "L" ? "Log out" : "Session Expired",
      logoutDateTime: safeFormat(item.logoutDateTime, "dd-MM-yyyy hh:mm:ss a"),
    }));
  }, [auditStampList, statusFilter, nameByUsername]);

  /* ---- handlers ---- */
  const quickRange = (days) => {
    setFromDate(daysAgo(days));
    setToDate(new Date());
    setRange(days);
  };

  return (
    <div>
      <h3 className="fancy-heading mt-3">
        Audit Stamping List
        <span className="underline-glow">
          <span className="pulse-dot"></span>
          <span className="pulse-dot"></span>
          <span className="pulse-dot"></span>
        </span>
      </h3>

      {/* Filters */}
      <div className="row g-2 justify-content-center align-items-end m-2 p-2 mb-4">
        <div className="col-12 col-md-3 text-start">
          <label className="form-label small fw-semibold mb-1 text-white">Username</label>
          <Select
            options={userList}
            value={selectedUser}
            onChange={(opt) => {
              if (!opt) return;
              setSelectedUser(opt);
              setStatusFilter("ALL");
            }}
            isSearchable
            className="text-start"
          />
        </div>

        <div className="col-6 col-md-2 text-start">
          <label className="form-label small fw-semibold mb-1 text-white">From</label>
          <DatePicker
            className="form-control"
            selected={fromDate}
            onChange={(d) => {
              if (!d) return;
              setFromDate(d);
              if (d > toDate) setToDate(d);
              setRange(null);
            }}
            dateFormat="dd-MM-yyyy"
            placeholderText="From Date"
            showMonthDropdown
            showYearDropdown
            dropdownMode="select"
            popperPlacement="bottom-start"
            maxDate={today}
            onKeyDown={(e) => e.preventDefault()}
          />
        </div>

        <div className="col-6 col-md-2 text-start">
          <label className="form-label small fw-semibold mb-1 text-white">To</label>
          <DatePicker
            className="form-control"
            selected={toDate}
            onChange={(d) => {
              if (!d) return;
              setToDate(d);
              setRange(null);
            }}
            dateFormat="dd-MM-yyyy"
            placeholderText="To Date"
            showMonthDropdown
            showYearDropdown
            dropdownMode="select"
            popperPlacement="bottom-start"
            minDate={fromDate}
            maxDate={today}
            onKeyDown={(e) => e.preventDefault()}
          />
        </div>

        <div className="col-12 col-md-auto">
          <div className="btn-group" role="group" aria-label="Quick date range">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                className={`btn ${range === r.days ? "btn-primary" : "btn-outline-secondary"}`}
                onClick={() => quickRange(r.days)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Counts */}
      <div className="row g-2 mx-2 mb-2">
        {tiles.map((t) => {
          const active = statusFilter === t.key;
          const body = (
            <>
              <div className="fs-4 fw-bold lh-1">{loading ? "…" : t.value}</div>
              <div className="small text-muted">{t.label}</div>
            </>
          );
          return (
            <div key={t.key} className="col-6 col-md">
              {t.static ? (
                <div className={`card card-body py-2 px-3 border-start border-1 rounded-4 border-${t.color}`}>{body}</div>
              ) : (
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(active ? "ALL" : t.key)}
                  className={`card card-body py-2 px-3 w-100 border-start border-1 rounded-4 border-${t.color}`}
                >
                  {body}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div id="card-body" className="p-2 mt-2">
        <Datatable columns={columns} data={mappedData} />
      </div>
    </div>
  );
};

export default AuditStampingList;