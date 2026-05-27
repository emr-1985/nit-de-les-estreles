import React, { useState, useEffect } from "react";
import { 
  Sparkles, 
  Calendar, 
  User, 
  CheckCircle, 
  AlertCircle, 
  Lock, 
  Unlock, 
  Settings, 
  LogOut, 
  Trash2, 
  Search, 
  Download, 
  Globe, 
  RefreshCw, 
  FileSpreadsheet, 
  Info, 
  Printer, 
  Plus, 
  X,
  Edit
} from "lucide-react";
import { dbService } from "./firebase";
import { translations } from "./translations";
import { findScheduleMatch } from "./matching";

function App() {
  // --- UI and Language State ---
  const [lang, setLang] = useState(() => {
    return localStorage.getItem("nde_lang") || "ca";
  });
  const t = translations[lang];

  const toggleLanguage = () => {
    const nextLang = lang === "ca" ? "es" : "ca";
    setLang(nextLang);
    localStorage.setItem("nde_lang", nextLang);
  };

  // --- Core Application State ---
  const [screen, setScreen] = useState("loading"); // loading, closed, form, matching, confirm, match_failed, success, admin
  const [settings, setSettings] = useState(null);
  const [activities, setActivities] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  // --- Student Registration Form ---
  const [studentName, setStudentName] = useState("");
  const [studentSurname, setStudentSurname] = useState("");
  const [selectedFavorites, setSelectedFavorites] = useState([]);
  const [matchedSchedule, setMatchedSchedule] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [registeredReceipt, setRegisteredReceipt] = useState(null);

  // --- Admin Dashboard State ---
  const [adminPassword, setAdminPassword] = useState("");
  const [adminAuthenticated, setAdminAuthenticated] = useState(() => {
    return localStorage.getItem("nde_admin_auth") === "true";
  });
  const [adminLoginError, setAdminLoginError] = useState("");
  const [adminTab, setAdminTab] = useState("grid"); // grid, capacities, manual
  const [adminSearch, setAdminSearch] = useState("");
  
  // Admin manual registration form
  const [manualName, setManualName] = useState("");
  const [manualSurname, setManualSurname] = useState("");
  const [manualSchedule, setManualSchedule] = useState([
    { activityId: "", time: "19:00" },
    { activityId: "", time: "19:30" },
    { activityId: "", time: "20:00" }
  ]);
  const [manualError, setManualError] = useState("");
  const [manualSuccessMsg, setManualSuccessMsg] = useState("");

  // Configuration slot times state
  const [slot1Time, setSlot1Time] = useState("19:00");
  const [slot2Time, setSlot2Time] = useState("19:30");
  const [slot3Time, setSlot3Time] = useState("20:00");
  const [isSavingTimes, setIsSavingTimes] = useState(false);
  const [timesError, setTimesError] = useState("");
  const [timesSuccess, setTimesSuccess] = useState("");

  // Edit capacity state
  const [editingCapacity, setEditingCapacity] = useState({}); // { 'activityId-slotKey': value }

  // Workshop CRUD state
  const [showAddWorkshopForm, setShowAddWorkshopForm] = useState(false);
  const [newWorkshopName, setNewWorkshopName] = useState("");
  const [newCap1900, setNewCap1900] = useState(30);
  const [newCap1930, setNewCap1930] = useState(30);
  const [newCap2000, setNewCap2000] = useState(30);
  const [editingWorkshopId, setEditingWorkshopId] = useState(null);
  const [editingWorkshopName, setEditingWorkshopName] = useState("");
  const [crudError, setCrudError] = useState("");

  // --- Firebase Real-time listeners ---
  useEffect(() => {
    // 1. Listen to ON/OFF configurations
    const unsubscribeSettings = dbService.listenToSettings((data) => {
      setSettings(data);
      // If we are not in admin view and the system gets turned off, route to closed
      if (screen !== "admin" && data && !data.registrationActive) {
        setScreen("closed");
      } else if (screen === "closed" && data && data.registrationActive) {
        setScreen("form");
      }
    });

    // 2. Listen to Activities
    const unsubscribeActivities = dbService.listenToActivities((data) => {
      setActivities(data);
      if (screen === "loading" && settings) {
        setScreen(settings.registrationActive ? "form" : "closed");
      }
    });

    // 3. Listen to Registrations
    const unsubscribeRegistrations = dbService.listenToRegistrations((data) => {
      setRegistrations(data);
    });

    return () => {
      unsubscribeSettings();
      unsubscribeActivities();
      unsubscribeRegistrations();
    };
  }, [screen, settings]);

  // Handle routing helper if settings load after activities
  useEffect(() => {
    if (screen === "loading" && settings && activities.length > 0) {
      setScreen(settings.registrationActive ? "form" : "closed");
    }
  }, [settings, activities]);

  // Synchronize slot times states with settings loaded from DB
  useEffect(() => {
    if (settings) {
      const times = settings.slotTimes || ["19:00", "19:30", "20:00"];
      setSlot1Time(times[0] || "19:00");
      setSlot2Time(times[1] || "19:30");
      setSlot3Time(times[2] || "20:00");

      setManualSchedule([
        { activityId: "", time: times[0] || "19:00" },
        { activityId: "", time: times[1] || "19:30" },
        { activityId: "", time: times[2] || "20:00" }
      ]);
    }
  }, [settings]);

  // --- Registration Logic ---

  // Handle choosing/clicking a favorite workshop card
  const handleSelectFavorite = (activityId) => {
    if (selectedFavorites.includes(activityId)) {
      setSelectedFavorites(selectedFavorites.filter(id => id !== activityId));
    } else {
      if (selectedFavorites.length < 4) {
        setSelectedFavorites([...selectedFavorites, activityId]);
      } else {
        // Swap out the first one if already selected 4 (premium carousel feel)
        setSelectedFavorites([...selectedFavorites.slice(1), activityId]);
      }
    }
  };

  // Find valid matching combination
  const handleFindMatch = (e) => {
    e.preventDefault();
    setRegistrationError("");

    const fullName = `${studentName.trim()} ${studentSurname.trim()}`;
    if (!studentName.trim() || !studentSurname.trim()) {
      setRegistrationError(t.errorEnterName);
      return;
    }

    if (selectedFavorites.length !== 4) {
      setRegistrationError(t.errorSelectFour);
      return;
    }

    // Enter matching loading state
    setScreen("matching");

    setTimeout(() => {
      const match = findScheduleMatch(selectedFavorites, activities);
      if (match) {
        setMatchedSchedule(match);
        setScreen("confirm");
      } else {
        setScreen("match_failed");
      }
    }, 1200); // Elegant latency for stellar calculations UI
  };

  // Sync to Google Sheet Webhook utility
  const syncToGoogleSheets = (fullName, matchedSchedule, url) => {
    if (!url) return;
    const slot1900 = matchedSchedule[0]?.activityName.split(" / ")[0] || "-";
    const slot1930 = matchedSchedule[1]?.activityName.split(" / ")[0] || "-";
    const slot2000 = matchedSchedule[2]?.activityName.split(" / ")[0] || "-";
    const parts = fullName.trim().split(" ");
    const name = parts[0] || "";
    const surname = parts.slice(1).join(" ") || "";

    fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        timestamp: new Date().toLocaleString(),
        name: name,
        surname: surname,
        slot1900: slot1900,
        slot1930: slot1930,
        slot2000: slot2000
      })
    }).catch(err => console.warn("Google Sheet sync failed:", err));
  };

  // Confirm schedule and write to DB via transactional security
  const handleConfirmRegistration = async () => {
    setIsSubmitting(true);
    setRegistrationError("");
    const fullName = `${studentName.trim()} ${studentSurname.trim()}`;

    try {
      const receipt = await dbService.registerStudent(
        fullName,
        selectedFavorites,
        matchedSchedule
      );
      setRegisteredReceipt({
        studentName: fullName,
        schedule: matchedSchedule
      });
      // Clear form
      setStudentName("");
      setStudentSurname("");
      setSelectedFavorites([]);
      setMatchedSchedule(null);
      
      setScreen("success");

      // Post-registration Google Sheets sync
      if (settings?.googleSheetsUrl) {
        syncToGoogleSheets(fullName, matchedSchedule, settings.googleSheetsUrl);
      }
    } catch (error) {
      console.error("Error committing registration:", error);
      if (error.message === "REGISTRATION_CLOSED") {
        setRegistrationError(lang === "ca" ? "El procés d'inscripció s'ha tancat fa poc." : "El proceso de inscripción se ha cerrado recientemente.");
        setScreen("closed");
      } else if (error.message === "DOUBLE_REGISTRATION") {
        setRegistrationError(lang === "ca" ? "Aquesta persona ja està inscrita al sistema." : "Esta persona ya está inscrita en el sistema.");
        setScreen("form");
      } else if (error.message.startsWith("SLOT_FULL:")) {
        const activityName = error.message.split(":")[1];
        setRegistrationError(lang === "ca" 
          ? `Lamentablement, el taller "${activityName}" s'ha omplert durant la confirmació.` 
          : `Lamentablemente, el taller "${activityName}" se ha llenado durante la confirmación.`
        );
        setScreen("form");
      } else {
        setRegistrationError(lang === "ca" ? "Error de connexió astrònica. Torna-ho a provar." : "Error de conexión astronómica. Vuelve a intentarlo.");
        setScreen("form");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Admin Login & Authentication ---
  const handleAdminLogin = (e) => {
    e.preventDefault();
    setAdminLoginError("");

    if (adminPassword === "estreles2026") {
      setAdminAuthenticated(true);
      localStorage.setItem("nde_admin_auth", "true");
      setAdminPassword("");
      setScreen("admin");
    } else {
      setAdminLoginError(t.adminIncorrectPassword);
    }
  };

  const handleAdminLogout = () => {
    setAdminAuthenticated(false);
    localStorage.removeItem("nde_admin_auth");
    setScreen(settings?.registrationActive ? "form" : "closed");
  };

  // --- Admin Capacity and Excel Grid Management ---
  const handleSaveCapacity = async (activityId, slotKey) => {
    const newVal = editingCapacity[`${activityId}-${slotKey}`];
    if (newVal === undefined || newVal === "") return;

    try {
      await dbService.updateActivityCapacity(activityId, slotKey, newVal);
      // Clean local edit state
      const nextEdits = { ...editingCapacity };
      delete nextEdits[`${activityId}-${slotKey}`];
      setEditingCapacity(nextEdits);
    } catch (err) {
      alert("Error actualitzant aforament.");
    }
  };

  const handleDeleteRegistration = async (reg) => {
    const confirmMsg = t.tableDeleteConfirm.replace("{name}", reg.studentName);
    if (window.confirm(confirmMsg)) {
      try {
        await dbService.deleteRegistration(reg.id, reg.studentName, reg.schedule);
      } catch (err) {
        alert("Error eliminant inscripció.");
      }
    }
  };

  // --- Workshop CRUD Action Handlers ---
  const handleAddWorkshop = async (e) => {
    e.preventDefault();
    setCrudError("");
    if (!newWorkshopName.trim()) return;

    try {
      await dbService.createActivity(
        newWorkshopName.trim(),
        newCap1900,
        newCap1930,
        newCap2000,
        settings?.slotTimes || ["19:00", "19:30", "20:00"]
      );
      setNewWorkshopName("");
      setNewCap1900(30);
      setNewCap1930(30);
      setNewCap2000(30);
      setShowAddWorkshopForm(false);
    } catch (err) {
      if (err.message === "ACTIVITY_EXISTS") {
        setCrudError(lang === "ca" ? "Ja existeix un taller amb aquest nom." : "Ya existe un taller con este nombre.");
      } else {
        setCrudError(lang === "ca" ? "Error creant el taller." : "Error creando el taller.");
      }
    }
  };

  const handleUpdateWorkshopName = async (activityId) => {
    if (!editingWorkshopName.trim()) return;
    try {
      await dbService.updateActivityName(activityId, editingWorkshopName.trim());
      setEditingWorkshopId(null);
      setEditingWorkshopName("");
    } catch (err) {
      alert("Error actualitzant nom.");
    }
  };

  const handleDeleteWorkshop = async (act) => {
    let totalAttendees = 0;
    Object.values(act.slots || {}).forEach(s => {
      totalAttendees += (s.attendees || []).length;
    });

    if (totalAttendees > 0) {
      const errorMsg = lang === "ca"
        ? `No es pot eliminar el taller "${act.name.split(" / ")[0]}" perquè hi ha ${totalAttendees} infants inscrits. Allibera les seves places primer.`
        : `No se puede eliminar el taller "${act.name.split(" / ")[1] || act.name}" porque hay ${totalAttendees} niños inscritos. Libera sus plazas primero.`;
      alert(errorMsg);
      return;
    }

    const confirmMsg = lang === "ca"
      ? `Estàs segur que vols eliminar el taller "${act.name.split(" / ")[0]}"?`
      : `¿Estás seguro de que deseas eliminar el taller "${act.name.split(" / ")[1] || act.name}"?`;

    if (window.confirm(confirmMsg)) {
      try {
        await dbService.deleteActivity(act.id);
      } catch (err) {
        if (err.message === "HAS_REGISTRATIONS") {
          const errorMsg = lang === "ca"
            ? "No es pot eliminar el taller perquè té inscripcions actives."
            : "No se puede eliminar el taller porque tiene inscripciones activas.";
          alert(errorMsg);
        } else {
          alert(lang === "ca" ? "Error eliminant el taller." : "Error al eliminar el taller.");
        }
      }
    }
  };

  // Admin Manual Registration
  const handleManualRegister = async (e) => {
    e.preventDefault();
    setManualError("");
    setManualSuccessMsg("");

    const fullName = `${manualName.trim()} ${manualSurname.trim()}`;
    if (!manualName.trim() || !manualSurname.trim()) {
      setManualError(t.errorEnterName);
      return;
    }

    // Validate that 3 unique activities are chosen
    const activeChoices = manualSchedule.map(s => s.activityId).filter(Boolean);
    if (activeChoices.length !== 3) {
      setManualError(lang === "ca" ? "Has de seleccionar 3 tallers diferents." : "Debes seleccionar 3 talleres diferentes.");
      return;
    }

    const uniqueChoices = new Set(activeChoices);
    if (uniqueChoices.size !== 3) {
      setManualError(lang === "ca" ? "No es poden repetir els tallers per al mateix infant." : "No se pueden repetir los talleres para el mismo niño.");
      return;
    }

    setIsSubmitting(true);

    try {
      // Resolve details
      const matchedSlots = manualSchedule.map(s => {
        const act = activities.find(a => a.id === s.activityId);
        return {
          activityId: s.activityId,
          activityName: act.name,
          time: s.time
        };
      });

      // Execute manual skip capacity check? 
      // The user wants teachers to register kids manually "rellenando el Excel, y punto".
      // So we can let them force it even if slot is full by passing it to Firestore, 
      // but wait: our standard registerStudent checks slot.attendees.length < slot.capacity inside the transaction.
      // If we want teachers to register manually even if full, we can let them adjust the capacity of that slot 
      // (increasing it by 1 in the Panel) and then register, which is cleaner and tracks numbers correctly!
      // Let's check capacity before submitting, and if it exceeds, warn them: "El taller està ple, incrementa l'aforament primer o tria un altre."
      let someFull = false;
      matchedSlots.forEach(slot => {
        const act = activities.find(a => a.id === slot.activityId);
        const slotKey = slot.time.replace(":", "-");
        const s = act.slots[slotKey];
        if (s && s.attendees.length >= s.capacity) {
          someFull = act.name;
        }
      });

      if (someFull) {
        setManualError(lang === "ca" 
          ? `El taller "${someFull}" està ple. Si us plau, incrementa el seu aforament a la pestanya 'Tallers' o canvia l'horari.` 
          : `El taller "${someFull}" está lleno. Por favor, incrementa su aforo en la pestaña 'Talleres' o cambia el horario.`
        );
        setIsSubmitting(false);
        return;
      }

      await dbService.registerStudent(fullName, activeChoices, matchedSlots);
      
      setManualSuccessMsg(t.adminManualRegSuccess);
      setManualName("");
      setManualSurname("");
      setManualSchedule([
        { activityId: "", time: settings?.slotTimes?.[0] || "19:00" },
        { activityId: "", time: settings?.slotTimes?.[1] || "19:30" },
        { activityId: "", time: settings?.slotTimes?.[2] || "20:00" }
      ]);

      // Post-registration Google Sheets sync
      if (settings?.googleSheetsUrl) {
        syncToGoogleSheets(fullName, matchedSlots, settings.googleSheetsUrl);
      }
    } catch (error) {
      if (error.message === "DOUBLE_REGISTRATION") {
        setManualError(lang === "ca" ? "Aquest infant ja està inscrit." : "Este niño ya está inscrito.");
      } else {
        setManualError(error.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save dynamic slot times to settings, activities, and registrations
  const handleSaveSlotTimes = async () => {
    setTimesError("");
    setTimesSuccess("");

    // Validate inputs
    const t1 = slot1Time.trim();
    const t2 = slot2Time.trim();
    const t3 = slot3Time.trim();

    if (!t1 || !t2 || !t3) {
      setTimesError(lang === "ca" ? "Has d'introduir els tres horaris." : "Debes introducir los tres horarios.");
      return;
    }

    // Time string format regex: HH:MM
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(t1) || !timeRegex.test(t2) || !timeRegex.test(t3)) {
      setTimesError(lang === "ca" ? "El format dels horaris ha de ser HH:MM (ex. 19:00)." : "El formato de los horarios debe ser HH:MM (ej. 19:00).");
      return;
    }

    if (t1 === t2 || t1 === t3 || t2 === t3) {
      setTimesError(lang === "ca" ? "Els horaris no es poden repetir." : "Los horarios no se pueden repetir.");
      return;
    }

    setIsSavingTimes(true);
    try {
      await dbService.updateSlotTimes([t1, t2, t3]);
      setTimesSuccess(lang === "ca" ? "Horaris actualitzats amb èxit!" : "¡Horarios actualizados con éxito!");
      setTimeout(() => setTimesSuccess(""), 4000);
    } catch (err) {
      console.error("Error saving slot times:", err);
      setTimesError(lang === "ca" ? "Error al desar els horaris." : "Error al guardar los horarios.");
    } finally {
      setIsSavingTimes(false);
    }
  };

  // --- Export to CSV (Excel) ---
  const handleExportCSV = () => {
    // Header columns
    const headers = [
      lang === "ca" ? "Nom" : "Nombre",
      lang === "ca" ? "Cognoms" : "Apellidos",
      lang === "ca" ? "Data Registre" : "Fecha Registro",
      lang === "ca" ? `Taller ${settings?.slotTimes?.[0] || "19:00"}` : `Taller ${settings?.slotTimes?.[0] || "19:00"}`,
      lang === "ca" ? `Taller ${settings?.slotTimes?.[1] || "19:30"}` : `Taller ${settings?.slotTimes?.[1] || "19:30"}`,
      lang === "ca" ? `Taller ${settings?.slotTimes?.[2] || "20:00"}` : `Taller ${settings?.slotTimes?.[2] || "20:00"}`
    ];

    const rows = registrations.map(reg => {
      // Map matched slots by index (sorted chronologically)
      const slot1900 = reg.schedule[0]?.activityName.split(" / ")[0] || "-";
      const slot1930 = reg.schedule[1]?.activityName.split(" / ")[0] || "-";
      const slot2000 = reg.schedule[2]?.activityName.split(" / ")[0] || "-";

      // Split name and surname
      const parts = reg.studentName.split(" ");
      const name = parts[0] || "";
      const surname = parts.slice(1).join(" ") || "";
      const dateStr = new Date(reg.timestamp).toLocaleString();

      return [
        `"${name.replace(/"/g, '""')}"`,
        `"${surname.replace(/"/g, '""')}"`,
        `"${dateStr}"`,
        `"${slot1900.replace(/"/g, '""')}"`,
        `"${slot1930.replace(/"/g, '""')}"`,
        `"${slot2000.replace(/"/g, '""')}"`
      ];
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `nit_de_les_estreles_inscripcions_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Browser print receipt helper ---
  const handlePrintReceipt = () => {
    window.print();
  };

  // --- Filtered registrations list ---
  const filteredRegs = registrations.filter(r => {
    if (!adminSearch.trim()) return true;
    return r.studentName.toLowerCase().includes(adminSearch.toLowerCase());
  });

  // --- Activity stats ---
  const totalKids = registrations.length;
  let totalSpotsLeft = 0;
  let fullClassesCount = 0;

  activities.forEach(act => {
    Object.values(act.slots || {}).forEach(s => {
      const left = s.capacity - s.attendees.length;
      totalSpotsLeft += Math.max(0, left);
      if (left <= 0) {
        fullClassesCount++;
      }
    });
  });

  // --- RENDER SCREEN DISPATCHER ---

  return (
    <div className="app-container">
      {/* Universal Stellar Header */}
      <header className="app-header">
        <div className="logo-container">
          <Sparkles className="logo-icon animate-pulse" style={{ color: "var(--color-secondary)", width: 28, height: 28 }} />
          <span className="logo-text">{t.title}</span>
        </div>
        
        <div className="controls-group">
          {/* Valenciano / Castellano Toggle */}
          <button onClick={toggleLanguage} className="lang-selector">
            <Globe size={16} />
            <span>{lang === "ca" ? "VAL" : "ESP"}</span>
          </button>

          {/* Quick link to /admin access */}
          {screen !== "admin" && (
            <button 
              onClick={() => {
                if (adminAuthenticated) setScreen("admin");
                else setScreen("admin-login");
              }} 
              className="admin-link"
            >
              Docents
            </button>
          )}
        </div>
      </header>

      {/* -------------------- SCREEN: LOADING -------------------- */}
      {screen === "loading" && (
        <main className="glass-panel" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1.5rem", padding: "4rem" }}>
          <div className="spinner"></div>
          <p style={{ color: "var(--text-secondary)", fontWeight: 500 }}>{t.loading}</p>
        </main>
      )}

      {/* -------------------- SCREEN: CLOSED (OFF PLACEHOLDER) -------------------- */}
      {screen === "closed" && (
        <main className="glass-panel text-center" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2rem", padding: "4rem 2rem" }}>
          <div style={{ padding: "1.5rem", background: "rgba(239, 68, 68, 0.1)", border: "1px dashed var(--color-danger)", borderRadius: "50%", color: "var(--color-danger)" }}>
            <Calendar size={48} />
          </div>
          <div>
            <h1 style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>{t.closedTitle}</h1>
            <p style={{ color: "var(--text-secondary)", maxWidth: "550px", margin: "0 auto", lineHeight: 1.6, fontSize: "1.05rem" }}>
              {settings?.placeholderText || t.closedSubtitle}
            </p>
          </div>
          <div className="notice-box" style={{ maxWidth: "550px", textAlign: "left" }}>
            <Info size={20} />
            <span>{t.teacherNotice}</span>
          </div>
        </main>
      )}

      {/* -------------------- SCREEN: REGISTRATION FORM -------------------- */}
      {screen === "form" && (
        <main className="glass-panel animate-fadeIn">
          <div style={{ marginBottom: "2rem" }}>
            <h2 style={{ fontSize: "1.6rem", marginBottom: "0.25rem" }}>{t.subtitle}</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              {lang === "ca" 
                ? "Completa les dades de l'infant i selecciona 4 activitats diferents per reservar plaça." 
                : "Completa los datos del niño/a y selecciona 4 actividades diferentes para reservar plaza."}
            </p>
          </div>

          <form onSubmit={handleFindMatch}>
            {/* Child Student Identification */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div className="form-group">
                <label className="form-label">{t.formLabelName}</label>
                <input 
                  type="text" 
                  className="input-text" 
                  placeholder={t.formPlaceholderName}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">{t.formLabelSurname}</label>
                <input 
                  type="text" 
                  className="input-text" 
                  placeholder={t.formPlaceholderSurname}
                  value={studentSurname}
                  onChange={(e) => setStudentSurname(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Selection Grid for Workshops */}
            <div style={{ marginTop: "1rem" }}>
              <label className="form-label">
                {t.selectionTitle} ({selectedFavorites.length}/4)
              </label>
              <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginTop: "-0.25rem", marginBottom: "1rem" }}>
                {t.selectionSubtitle}
              </p>

              <div className="workshop-grid">
                {activities.map(act => {
                  const isSelected = selectedFavorites.includes(act.id);
                  
                  // Compute total remaining places in all slots of this workshop
                  let spotsLeft = 0;
                  Object.values(act.slots || {}).forEach(s => {
                    spotsLeft += Math.max(0, s.capacity - s.attendees.length);
                  });

                  const isSoldOut = spotsLeft <= 0;

                  return (
                    <div 
                      key={act.id} 
                      className={`workshop-card ${isSelected ? 'selected' : ''} ${isSoldOut ? 'disabled' : ''}`}
                      onClick={() => !isSoldOut && handleSelectFavorite(act.id)}
                    >
                      {isSoldOut ? (
                        <span className="badge-status full">{t.noPlacesLeft}</span>
                      ) : isSelected ? (
                        <span className="badge-status selected">{t.selectedBadge}</span>
                      ) : null}
                      
                      <div className="workshop-info">
                        <h3>{lang === "ca" ? act.name.split(" / ")[0] : act.name.split(" / ")[1] || act.name}</h3>
                      </div>
                      
                      <span className="workshop-capacity">
                        <User size={12} />
                        {isSoldOut ? t.noPlacesLeft : spotsLeft === 1 ? t.placesLeftSingular : t.placesLeft.replace("{n}", spotsLeft)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Error notifications */}
            {registrationError && (
              <div style={{ display: "flex", gap: "0.5rem", color: "var(--color-danger)", marginBottom: "1.5rem", fontWeight: 600, alignItems: "center" }}>
                <AlertCircle size={18} />
                <span>{registrationError}</span>
              </div>
            )}

            {/* Submit check button */}
            <button 
              type="submit" 
              className="btn-primary"
              disabled={selectedFavorites.length !== 4 || !studentName.trim() || !studentSurname.trim()}
            >
              <Sparkles size={18} />
              <span>{lang === "ca" ? "Generar Itinerari Estelar" : "Generar Itinerario Estelar"}</span>
            </button>
          </form>

          {/* Teacher assistance notice box */}
          <div className="notice-box">
            <Info size={20} />
            <span>{t.teacherNotice}</span>
          </div>
        </main>
      )}

      {/* -------------------- SCREEN: MATCHING LOADER -------------------- */}
      {screen === "matching" && (
        <main className="glass-panel text-center" style={{ padding: "4rem 2rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "1.5rem" }}>
          <div className="spinner" style={{ width: 48, height: 48, borderWidth: 4 }}></div>
          <h2 style={{ fontSize: "1.5rem" }}>{t.matchingTitle}</h2>
          <p style={{ color: "var(--text-secondary)", maxWidth: "400px" }}>{t.matchingDescription}</p>
        </main>
      )}

      {/* -------------------- SCREEN: MATCH CONFIRMATION -------------------- */}
      {screen === "confirm" && matchedSchedule && (
        <main className="glass-panel animate-fadeIn">
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <div style={{ display: "inline-flex", padding: "1rem", background: "rgba(6, 182, 212, 0.1)", borderRadius: "50%", color: "var(--color-secondary)", marginBottom: "1rem" }}>
              <CheckCircle size={36} />
            </div>
            <h2 style={{ fontSize: "1.75rem", marginBottom: "0.5rem" }}>{t.matchSuccessTitle}</h2>
            <p style={{ color: "var(--text-secondary)" }}>
              {t.matchSuccessSubtitle.replace("{name}", `${studentName} ${studentSurname}`)}
            </p>
          </div>

          <div className="schedule-summary">
            {matchedSchedule.map((item, idx) => (
              <div key={idx} className="schedule-item">
                <div className="schedule-details">
                  <span className="schedule-activity">
                    {lang === "ca" ? item.activityName.split(" / ")[0] : item.activityName.split(" / ")[1] || item.activityName}
                  </span>
                  <span className="schedule-time">{item.time} h</span>
                </div>
                <div style={{ fontSize: "0.75rem", padding: "0.25rem 0.5rem", borderRadius: "6px", background: "rgba(16, 185, 129, 0.15)", color: "var(--color-success)", fontWeight: 700 }}>
                  {lang === "ca" ? "Assignat" : "Asignado"}
                </div>
              </div>
            ))}
          </div>

          {registrationError && (
            <div style={{ display: "flex", gap: "0.5rem", color: "var(--color-danger)", marginBottom: "1.5rem", fontWeight: 600, alignItems: "center" }}>
              <AlertCircle size={18} />
              <span>{registrationError}</span>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <button 
              onClick={handleConfirmRegistration} 
              className="btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <div className="spinner" style={{ width: 16, height: 16, borderLeftColor: "white" }}></div>
                  <span>{t.matchConfirming}</span>
                </>
              ) : (
                <>
                  <CheckCircle size={18} />
                  <span>{t.matchConfirmBtn}</span>
                </>
              )}
            </button>
            
            <button 
              onClick={() => setScreen("form")} 
              className="btn-secondary" 
              style={{ justifyContent: "center" }}
              disabled={isSubmitting}
            >
              {t.matchCancelBtn}
            </button>
          </div>
        </main>
      )}

      {/* -------------------- SCREEN: MATCH FAILED -------------------- */}
      {screen === "match_failed" && (
        <main className="glass-panel text-center" style={{ padding: "4rem 2rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "1.5rem" }}>
          <div style={{ padding: "1.25rem", background: "rgba(245, 158, 11, 0.1)", borderRadius: "50%", color: "var(--color-warning)" }}>
            <AlertCircle size={40} />
          </div>
          <h2 style={{ fontSize: "1.6rem" }}>{t.matchFailedTitle}</h2>
          <p style={{ color: "var(--text-secondary)", maxWidth: "450px", lineHeight: 1.6 }}>
            {t.matchFailedText}
          </p>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", maxWidth: "450px" }}>
            {t.matchFailedSuggestion}
          </p>

          <div style={{ width: "100%", maxWidth: "300px", marginTop: "1rem" }}>
            <button onClick={() => setScreen("form")} className="btn-primary">
              {t.matchFailedBtn}
            </button>
          </div>
        </main>
      )}

      {/* -------------------- SCREEN: REGISTRATION SUCCESS RECEIPT -------------------- */}
      {screen === "success" && registeredReceipt && (
        <main className="glass-panel animate-fadeIn success-card">
          <div className="success-icon-container">
            <CheckCircle size={40} />
          </div>
          <div>
            <h2 style={{ fontSize: "1.8rem", marginBottom: "0.5rem" }}>{t.successTitle}</h2>
            <p style={{ color: "var(--text-secondary)" }}>
              {t.successSubtitle.replace("{name}", registeredReceipt.studentName)}
            </p>
          </div>

          {/* Printable Ticket Receipt */}
          <div 
            id="print-receipt-ticket"
            style={{ 
              width: "100%", 
              background: "rgba(255,255,255,0.02)", 
              border: "1px dashed var(--border-glass-glow)", 
              borderRadius: "16px", 
              padding: "1.5rem",
              textAlign: "left"
            }}
          >
            <div style={{ borderBottom: "1px dashed var(--border-glass)", paddingBottom: "0.75rem", marginBottom: "1rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 800, color: "var(--color-secondary)", fontSize: "1.1rem" }}>{t.title}</span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{new Date().toLocaleDateString()}</span>
            </div>
            
            <p style={{ fontSize: "0.85rem", textTransform: "uppercase", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.25rem" }}>
              {lang === "ca" ? "ALUMNE/A:" : "ALUMNO/A:"}
            </p>
            <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "1.25rem", color: "var(--text-primary)" }}>
              {registeredReceipt.studentName}
            </h3>

            <p style={{ fontSize: "0.85rem", textTransform: "uppercase", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.5rem" }}>
              {t.successDetailsTitle}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {registeredReceipt.schedule.map((item, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0.75rem", background: "rgba(0,0,0,0.3)", borderRadius: "8px" }}>
                  <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                    {lang === "ca" ? item.activityName.split(" / ")[0] : item.activityName.split(" / ")[1] || item.activityName}
                  </span>
                  <span style={{ color: "var(--color-secondary)", fontWeight: 700 }}>{item.time} h</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1rem", width: "100%" }}>
            <button onClick={handlePrintReceipt} className="btn-primary">
              <Printer size={18} />
              <span>{t.successPrintBtn}</span>
            </button>
            <button onClick={() => setScreen("form")} className="btn-secondary" style={{ justifyContent: "center" }}>
              {t.successNewBtn}
            </button>
          </div>
        </main>
      )}

      {/* -------------------- SCREEN: ADMIN LOGIN / ACCESS -------------------- */}
      {screen === "admin-login" && (
        <main className="glass-panel animate-fadeIn" style={{ maxWidth: "450px", margin: "2rem auto", width: "100%" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <Lock size={36} style={{ color: "var(--color-primary)", marginBottom: "0.75rem" }} />
            <h2 style={{ fontSize: "1.5rem" }}>{t.adminTitle}</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>{t.adminSubtitle}</p>
          </div>

          <form onSubmit={handleAdminLogin}>
            <div className="form-group">
              <label className="form-label">{t.adminPasswordLabel}</label>
              <input 
                type="password" 
                className="input-text" 
                placeholder={t.adminPasswordPlaceholder}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                autoFocus
                required
              />
            </div>

            {adminLoginError && (
              <p style={{ color: "var(--color-danger)", marginBottom: "1.5rem", fontWeight: 600, fontSize: "0.9rem" }}>
                {adminLoginError}
              </p>
            )}

            <div style={{ display: "flex", gap: "1rem" }}>
              <button type="submit" className="btn-primary" style={{ flexGrow: 2 }}>
                {t.adminLoginBtn}
              </button>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={() => setScreen(settings?.registrationActive ? "form" : "closed")}
              >
                {lang === "ca" ? "Tornar" : "Volver"}
              </button>
            </div>
          </form>
        </main>
      )}

      {/* -------------------- SCREEN: FULL ADMIN DASHBOARD -------------------- */}
      {screen === "admin" && adminAuthenticated && (
        <main className="glass-panel animate-fadeIn admin-container">
          {/* Header Controls for Admin */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-glass)", paddingBottom: "1.5rem", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <h2 style={{ fontSize: "1.75rem" }}>{t.adminTitle}</h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>{t.adminSubtitle}</p>
            </div>
            
            <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
              {/* Export Spreadsheet button */}
              <button onClick={handleExportCSV} className="btn-secondary">
                <FileSpreadsheet size={16} />
                <span>{t.adminExportBtn}</span>
              </button>
              
              {/* Exit Admin */}
              <button onClick={handleAdminLogout} className="btn-secondary" style={{ borderColor: "rgba(239, 68, 68, 0.3)", color: "var(--color-danger)" }}>
                <LogOut size={16} />
                <span>{t.adminLogoutBtn}</span>
              </button>
            </div>
          </div>

          {/* Admin Stats Grid */}
          <div className="admin-stats-bar">
            <div className="stat-card">
              <span className="stat-value">{totalKids}</span>
              <span className="stat-label">{t.statTotalKids}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value" style={{ color: "var(--color-warning)" }}>{fullClassesCount}</span>
              <span className="stat-label">{t.statTallersOcupats}</span>
            </div>
            <div className="stat-card">
              <span className="stat-value" style={{ color: "var(--color-success)" }}>{totalSpotsLeft}</span>
              <span className="stat-label">{t.statTotalSpotsLeft}</span>
            </div>
          </div>

          {/* ON/OFF Web Toggle Panel & Google Sheet Integration */}
          {settings && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "2rem" }}>
              <div className="admin-toolbar" style={{ margin: 0 }}>
                <div className="toggle-wrapper">
                  <span>{t.adminSystemStatus}:</span>
                  <span style={{ 
                    color: settings.registrationActive ? "var(--color-success)" : "var(--color-danger)",
                    background: settings.registrationActive ? "rgba(16, 185, 129, 0.1)" : "rgba(239, 68, 68, 0.1)",
                    padding: "0.25rem 0.65rem",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    fontWeight: 800
                  }}>
                    {settings.registrationActive ? t.adminStatusActive : t.adminStatusInactive}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  {/* Switch button */}
                  <label className="switch">
                    <input 
                      type="checkbox" 
                      checked={settings.registrationActive} 
                      onChange={(e) => dbService.updateSettings({ registrationActive: e.target.checked })}
                    />
                    <span className="slider"></span>
                  </label>
                  <span style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                    {settings.registrationActive ? t.adminToggleInactive : t.adminToggleActive}
                  </span>
                </div>
              </div>

              {/* Google Sheets Sync Webhook input */}
              <div style={{ background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border-glass)", padding: "1.25rem", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <FileSpreadsheet size={16} style={{ color: "var(--color-secondary)" }} />
                  <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                    {lang === "ca" ? "Sincronització en temps real amb Google Sheets (Drive)" : "Sincronización en tiempo real con Google Sheets (Drive)"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "1rem", width: "100%" }}>
                  <input 
                    type="url" 
                    className="input-text" 
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={settings.googleSheetsUrl || ""}
                    onChange={(e) => dbService.updateSettings({ googleSheetsUrl: e.target.value })}
                    style={{ padding: "0.6rem 1rem", fontSize: "0.9rem", flexGrow: 1 }}
                  />
                </div>
                <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                  {lang === "ca" 
                    ? "Enganxa la URL de la teva Apps Script publicada com a aplicació web per enviar les inscripcions al teu Google Drive a l'instant." 
                    : "Pega la URL de tu Apps Script publicada como aplicación web para enviar las inscripciones a tu Google Drive al instante."}
                </span>
              </div>

              {/* Slot Times Configuration */}
              <div style={{ background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border-glass)", padding: "1.25rem", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Calendar size={16} style={{ color: "var(--color-secondary)" }} />
                  <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                    {lang === "ca" ? "Configuració d'Horaris dels Tallers" : "Configuración de Horarios de los Talleres"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flex: 1, minWidth: "100px" }}>
                    <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Taller 1</label>
                    <input 
                      type="text" 
                      className="input-text" 
                      value={slot1Time} 
                      onChange={(e) => setSlot1Time(e.target.value)}
                      placeholder="19:00"
                      style={{ padding: "0.5rem 0.75rem", fontSize: "0.9rem", textAlign: "center" }}
                    />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flex: 1, minWidth: "100px" }}>
                    <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Taller 2</label>
                    <input 
                      type="text" 
                      className="input-text" 
                      value={slot2Time} 
                      onChange={(e) => setSlot2Time(e.target.value)}
                      placeholder="19:30"
                      style={{ padding: "0.5rem 0.75rem", fontSize: "0.9rem", textAlign: "center" }}
                    />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flex: 1, minWidth: "100px" }}>
                    <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Taller 3</label>
                    <input 
                      type="text" 
                      className="input-text" 
                      value={slot3Time} 
                      onChange={(e) => setSlot3Time(e.target.value)}
                      placeholder="20:00"
                      style={{ padding: "0.5rem 0.75rem", fontSize: "0.9rem", textAlign: "center" }}
                    />
                  </div>
                  <button 
                    onClick={handleSaveSlotTimes}
                    className="btn-primary" 
                    style={{ padding: "0.5rem 1rem", fontSize: "0.85rem", height: "38px", minWidth: "140px" }}
                    disabled={isSavingTimes}
                  >
                    {isSavingTimes ? (lang === "ca" ? "Guardant..." : "Guardando...") : (lang === "ca" ? "Actualitzar Horaris" : "Actualizar Horarios")}
                  </button>
                </div>
                {timesError && (
                  <span style={{ fontSize: "0.85rem", color: "var(--color-danger)", fontWeight: 600, display: "block", marginTop: "0.25rem" }}>{timesError}</span>
                )}
                {timesSuccess && (
                  <span style={{ fontSize: "0.85rem", color: "var(--color-success)", fontWeight: 600, display: "block", marginTop: "0.25rem" }}>{timesSuccess}</span>
                )}
              </div>
            </div>
          )}

          {/* Tab Navigation links */}
          <div style={{ display: "flex", borderBottom: "1px solid var(--border-glass)", marginBottom: "2rem", gap: "1.5rem" }}>
            <button 
              onClick={() => setAdminTab("grid")} 
              style={{ 
                background: "none", 
                border: "none", 
                color: adminTab === "grid" ? "var(--color-secondary)" : "var(--text-muted)", 
                padding: "0.75rem 0.25rem", 
                fontWeight: 700, 
                fontSize: "1rem", 
                cursor: "pointer", 
                borderBottom: adminTab === "grid" ? "3px solid var(--color-secondary)" : "3px solid transparent",
                transition: "var(--transition-smooth)"
              }}
            >
              {lang === "ca" ? "Inscripcions (Excel Grid)" : "Inscripciones (Excel Grid)"}
            </button>
            <button 
              onClick={() => setAdminTab("capacities")} 
              style={{ 
                background: "none", 
                border: "none", 
                color: adminTab === "capacities" ? "var(--color-secondary)" : "var(--text-muted)", 
                padding: "0.75rem 0.25rem", 
                fontWeight: 700, 
                fontSize: "1rem", 
                cursor: "pointer", 
                borderBottom: adminTab === "capacities" ? "3px solid var(--color-secondary)" : "3px solid transparent",
                transition: "var(--transition-smooth)"
              }}
            >
              {t.adminCapacityTitle}
            </button>
            <button 
              onClick={() => setAdminTab("manual")} 
              style={{ 
                background: "none", 
                border: "none", 
                color: adminTab === "manual" ? "var(--color-secondary)" : "var(--text-muted)", 
                padding: "0.75rem 0.25rem", 
                fontWeight: 700, 
                fontSize: "1rem", 
                cursor: "pointer", 
                borderBottom: adminTab === "manual" ? "3px solid var(--color-secondary)" : "3px solid transparent",
                transition: "var(--transition-smooth)"
              }}
            >
              {t.adminManualRegTitle}
            </button>
          </div>

          {/* -------------------- TAB: REGISTRATIONS EXCEL GRID -------------------- */}
          {adminTab === "grid" && (
            <div className="animate-fadeIn">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", gap: "1rem", flexWrap: "wrap" }}>
                {/* Live search input */}
                <div className="admin-search-wrapper" style={{ position: "relative" }}>
                  <Search size={16} style={{ position: "absolute", left: "1rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input 
                    type="text" 
                    className="input-text" 
                    placeholder={t.tableSearchPlaceholder}
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    style={{ paddingLeft: "2.75rem", fontSize: "0.95rem" }}
                  />
                  {adminSearch && (
                    <button 
                      onClick={() => setAdminSearch("")} 
                      style={{ position: "absolute", right: "1rem", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: 600 }}>
                  {lang === "ca" 
                    ? `Mostrant ${filteredRegs.length} de ${registrations.length} inscripcions` 
                    : `Mostrando ${filteredRegs.length} de ${registrations.length} inscripciones`}
                </div>
              </div>

              {/* Grid Database Table */}
              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t.tableHeaderName}</th>
                      <th>{settings?.slotTimes?.[0] || "19:00"} h</th>
                      <th>{settings?.slotTimes?.[1] || "19:30"} h</th>
                      <th>{settings?.slotTimes?.[2] || "20:00"} h</th>
                      <th>{t.tableHeaderRegTime}</th>
                      <th style={{ textAlign: "center" }}>{t.tableHeaderActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegs.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
                          {t.tableNoData}
                        </td>
                      </tr>
                    ) : (
                      filteredRegs.map(reg => {
                        const s1900 = reg.schedule[0]?.activityName || "-";
                        const s1930 = reg.schedule[1]?.activityName || "-";
                        const s2000 = reg.schedule[2]?.activityName || "-";

                        return (
                          <tr key={reg.id}>
                            <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{reg.studentName}</td>
                            <td><span style={{ fontSize: "0.85rem" }}>{lang === "ca" ? s1900.split(" / ")[0] : s1900.split(" / ")[1] || s1900}</span></td>
                            <td><span style={{ fontSize: "0.85rem" }}>{lang === "ca" ? s1930.split(" / ")[0] : s1930.split(" / ")[1] || s1930}</span></td>
                            <td><span style={{ fontSize: "0.85rem" }}>{lang === "ca" ? s2000.split(" / ")[0] : s2000.split(" / ")[1] || s2000}</span></td>
                            <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{new Date(reg.timestamp).toLocaleTimeString()}</td>
                            <td style={{ textAlign: "center" }}>
                              <button 
                                onClick={() => handleDeleteRegistration(reg)} 
                                className="btn-icon-danger"
                                title="Eliminar inscripció"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* -------------------- TAB: CAPACITIES AND SLOTS MANAGEMENT -------------------- */}
          {adminTab === "capacities" && (
            <div className="animate-fadeIn">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: 0 }}>
                  {lang === "ca" 
                    ? "Gestiona els cursos, afegeix-ne de nous, modifica els noms o aforaments en temps real." 
                    : "Gestiona los cursos, añade nuevos, modifica los nombres o aforos en tiempo real."}
                </p>
                <button 
                  onClick={() => setShowAddWorkshopForm(!showAddWorkshopForm)} 
                  className="btn-secondary"
                  style={{ background: showAddWorkshopForm ? "rgba(239, 68, 68, 0.1)" : "rgba(139, 92, 246, 0.1)", borderColor: showAddWorkshopForm ? "rgba(239, 68, 68, 0.3)" : "rgba(139, 92, 246, 0.3)", color: showAddWorkshopForm ? "var(--color-danger)" : "var(--color-secondary)", padding: "0.5rem 1rem", borderRadius: "10px", display: "flex", alignItems: "center", gap: "0.5rem" }}
                >
                  {showAddWorkshopForm ? <X size={16} /> : <Plus size={16} />}
                  <span>{showAddWorkshopForm ? (lang === "ca" ? "Cancel·lar" : "Cancelar") : (lang === "ca" ? "Nou Taller" : "Nuevo Taller")}</span>
                </button>
              </div>

              {/* Add New Workshop Form Box */}
              {showAddWorkshopForm && (
                <div className="glass-panel animate-fadeIn" style={{ padding: "1.5rem", borderRadius: "16px", marginBottom: "2rem", border: "1px solid var(--border-glass-glow)" }}>
                  <h4 style={{ color: "var(--color-secondary)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Plus size={18} />
                    <span>{lang === "ca" ? "Afegir Nou Taller" : "Añadir Nuevo Taller"}</span>
                  </h4>
                  
                  <form onSubmit={handleAddWorkshop}>
                    <div className="form-group" style={{ marginBottom: "1.25rem" }}>
                      <label className="form-label" style={{ fontSize: "0.75rem" }}>
                        {lang === "ca" ? "Nom del Taller (s'aconsella format 'Valencià / Castellà'):" : "Nombre del Taller (se aconseja formato 'Valenciano / Castellano'):"}
                      </label>
                      <input 
                        type="text" 
                        className="input-text"
                        placeholder="Ex. Robòtica / Robótica"
                        value={newWorkshopName}
                        onChange={(e) => setNewWorkshopName(e.target.value)}
                        required
                        style={{ padding: "0.75rem 1rem", fontSize: "0.95rem" }}
                      />
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.75rem" }}>Aforo {settings?.slotTimes?.[0] || "19:00"} h</label>
                        <input 
                          type="number" 
                          min="1" 
                          max="100" 
                          className="input-text" 
                          value={newCap1900} 
                          onChange={(e) => setNewCap1900(e.target.value)} 
                          required
                          style={{ padding: "0.6rem", fontSize: "0.95rem", textAlign: "center" }}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.75rem" }}>Aforo {settings?.slotTimes?.[1] || "19:30"} h</label>
                        <input 
                          type="number" 
                          min="1" 
                          max="100" 
                          className="input-text" 
                          value={newCap1930} 
                          onChange={(e) => setNewCap1930(e.target.value)} 
                          required
                          style={{ padding: "0.6rem", fontSize: "0.95rem", textAlign: "center" }}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.75rem" }}>Aforo {settings?.slotTimes?.[2] || "20:00"} h</label>
                        <input 
                          type="number" 
                          min="1" 
                          max="100" 
                          className="input-text" 
                          value={newCap2000} 
                          onChange={(e) => setNewCap2000(e.target.value)} 
                          required
                          style={{ padding: "0.6rem", fontSize: "0.95rem", textAlign: "center" }}
                        />
                      </div>
                    </div>

                    {crudError && (
                      <p style={{ color: "var(--color-danger)", marginBottom: "1rem", fontWeight: 600, fontSize: "0.85rem" }}>{crudError}</p>
                    )}

                    <button type="submit" className="btn-primary" style={{ padding: "0.75rem" }}>
                      <Plus size={16} />
                      <span>{lang === "ca" ? "Guardar Taller" : "Guardar Taller"}</span>
                    </button>
                  </form>
                </div>
              )}

              <div className="settings-workshop-list">
                {activities.map(act => (
                  <div key={act.id} className="settings-workshop-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      {editingWorkshopId === act.id ? (
                        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", alignItems: "center" }}>
                          <input 
                            type="text" 
                            className="input-text"
                            value={editingWorkshopName}
                            onChange={(e) => setEditingWorkshopName(e.target.value)}
                            style={{ padding: "0.4rem 0.6rem", fontSize: "0.9rem", flexGrow: 1 }}
                            autoFocus
                          />
                          <button 
                            onClick={() => handleUpdateWorkshopName(act.id)}
                            className="btn-secondary"
                            style={{ padding: "0.4rem", borderRadius: "6px", background: "var(--color-success)", color: "white", borderColor: "transparent" }}
                          >
                            <CheckCircle size={14} />
                          </button>
                          <button 
                            onClick={() => { setEditingWorkshopId(null); setEditingWorkshopName(""); }}
                            className="btn-secondary"
                            style={{ padding: "0.4rem", borderRadius: "6px", background: "rgba(255,255,255,0.05)" }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.5rem" }}>
                          <h4 style={{ margin: 0, border: "none", padding: 0, fontSize: "1.1rem" }}>
                            {lang === "ca" ? act.name.split(" / ")[0] : act.name.split(" / ")[1] || act.name}
                          </h4>
                          <div style={{ display: "flex", gap: "0.35rem" }}>
                            <button 
                              onClick={() => { setEditingWorkshopId(act.id); setEditingWorkshopName(act.name); }}
                              className="btn-secondary"
                              style={{ padding: "0.3rem", borderRadius: "6px", fontSize: "0.75rem", border: "none" }}
                              title={lang === "ca" ? "Editar Nom" : "Editar Nombre"}
                            >
                              <Edit size={12} style={{ color: "var(--text-muted)" }} />
                            </button>
                            <button 
                              onClick={() => handleDeleteWorkshop(act)}
                              className="btn-secondary"
                              style={{ padding: "0.3rem", borderRadius: "6px", fontSize: "0.75rem", border: "none" }}
                              title={lang === "ca" ? "Eliminar Taller" : "Eliminar Taller"}
                            >
                              <Trash2 size={12} style={{ color: "var(--color-danger)" }} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      {Object.values(act.slots || {}).map(slot => {
                        const slotKey = slot.time.replace(":", "-");
                        const editVal = editingCapacity[`${act.id}-${slotKey}`];
                        const inputVal = editVal !== undefined ? editVal : slot.capacity;

                        return (
                          <div key={slot.time} className="settings-slot-row">
                            <span style={{ fontWeight: 600, color: "var(--color-secondary)", fontSize: "0.9rem" }}>{slot.time} h</span>
                            
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                {slot.attendees.length} /
                              </span>
                              <input 
                                type="number" 
                                min={slot.attendees.length}
                                max="100"
                                className="input-number-mini"
                                value={inputVal}
                                onChange={(e) => setEditingCapacity({
                                  ...editingCapacity,
                                  [`${act.id}-${slotKey}`]: e.target.value
                                })}
                                style={{ padding: "0.25rem 0.4rem", fontSize: "0.85rem" }}
                              />
                              {editVal !== undefined && editVal !== slot.capacity && (
                                <button 
                                  onClick={() => handleSaveCapacity(act.id, slotKey)}
                                  className="btn-secondary"
                                  style={{ padding: "0.35rem 0.65rem", fontSize: "0.75rem", borderRadius: "6px", background: "var(--color-success)", color: "white", borderColor: "transparent" }}
                                >
                                  OK
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* -------------------- TAB: TEACHER MANUAL REGISTRATION FORM -------------------- */}
          {adminTab === "manual" && (
            <div className="animate-fadeIn" style={{ maxWidth: "600px" }}>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "2rem" }}>
                {lang === "ca" 
                  ? "Afegeix manualment un infant saltant-te el procés de combinacions favorites. Assigna directament cada taller a cada hora."
                  : "Añade manualmente un niño/a saltándote el proceso de combinaciones favoritas. Asigna directamente cada taller a cada hora."}
              </p>

              <form onSubmit={handleManualRegister}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem", marginBottom: "1.25rem" }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">{t.formLabelName}</label>
                    <input 
                      type="text" 
                      className="input-text" 
                      value={manualName} 
                      onChange={(e) => setManualName(e.target.value)} 
                      required 
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">{t.formLabelSurname}</label>
                    <input 
                      type="text" 
                      className="input-text" 
                      value={manualSurname} 
                      onChange={(e) => setManualSurname(e.target.value)} 
                      required 
                    />
                  </div>
                </div>

                <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "14px", padding: "1.5rem", marginBottom: "1.5rem", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                  <h4 style={{ color: "var(--color-secondary)", marginBottom: "-0.5rem" }}>
                    {lang === "ca" ? "Assignació d'Horaris" : "Asignación de Horarios"}
                  </h4>
                  
                  {manualSchedule.map((item, idx) => (
                    <div key={idx} style={{ display: "grid", gridTemplateColumns: "100px 1fr", alignItems: "center", gap: "1rem" }}>
                      <span style={{ fontWeight: 700 }}>{item.time} h:</span>
                      
                      <select 
                        className="input-text" 
                        value={item.activityId} 
                        onChange={(e) => {
                          const nextSched = [...manualSchedule];
                          nextSched[idx].activityId = e.target.value;
                          setManualSchedule(nextSched);
                        }}
                        style={{ padding: "0.6rem 1rem", fontSize: "0.95rem" }}
                        required
                      >
                        <option value="">-- {lang === "ca" ? "Tria taller" : "Elige taller"} --</option>
                        {activities.map(act => {
                          const slotKey = item.time.replace(":", "-");
                          const slot = act.slots[slotKey];
                          const spots = slot ? slot.capacity - slot.attendees.length : 0;
                          
                          return (
                            <option key={act.id} value={act.id}>
                              {lang === "ca" ? act.name.split(" / ")[0] : act.name.split(" / ")[1] || act.name} ({spots} lliures)
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  ))}
                </div>

                {manualError && (
                  <div style={{ display: "flex", gap: "0.5rem", color: "var(--color-danger)", marginBottom: "1.5rem", fontWeight: 600, alignItems: "center" }}>
                    <AlertCircle size={18} />
                    <span>{manualError}</span>
                  </div>
                )}

                {manualSuccessMsg && (
                  <div style={{ display: "flex", gap: "0.5rem", color: "var(--color-success)", marginBottom: "1.5rem", fontWeight: 600, alignItems: "center" }}>
                    <CheckCircle size={18} />
                    <span>{manualSuccessMsg}</span>
                  </div>
                )}

                <button type="submit" className="btn-primary" disabled={isSubmitting}>
                  <Plus size={18} />
                  <span>{t.adminManualRegBtn}</span>
                </button>
              </form>
            </div>
          )}
        </main>
      )}

      {/* Elegant cosmic footer */}
      <footer style={{ marginTop: "3rem", padding: "1.5rem 0", borderTop: "1px solid rgba(255,255,255,0.05)", textAlign: "center", color: "var(--text-muted)", fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
        <p>© {new Date().getFullYear()} - {t.title} - Ajuntament de les Estreles & Escola Colegi ✨</p>
        <p style={{ fontSize: "0.75rem", opacity: 0.8 }}>
          {lang === "ca" ? "Fet amb ❤️ per als infants de l'escola" : "Hecho con ❤️ para los niños y niñas de la escuela"}
        </p>
      </footer>
    </div>
  );
}

export default App;
