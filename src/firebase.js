import { initializeApp, getApps } from "firebase/app";
import { 
  getFirestore, 
  doc, 
  collection, 
  onSnapshot, 
  updateDoc, 
  runTransaction, 
  getDocs, 
  setDoc,
  deleteDoc,
  query,
  orderBy
} from "firebase/firestore";

// Default/mock seed data for the 8 activities
const defaultActivities = [
  { id: "robotica", name: "Robòtica i Drons / Robótica y Drones", capacity: 30, schedules: ["19:00", "19:30", "20:00"] },
  { id: "quimica", name: "Laboratori del Petit Químic / Laboratorio del Pequeño Químico", capacity: 25, schedules: ["19:00", "19:30", "20:00"] },
  { id: "astronomia", name: "Taller d'Astronomia i Telescopis / Taller de Astronomía y Telescopios", capacity: 40, schedules: ["19:00", "19:30", "20:00"] },
  { id: "escacs", name: "Escacs Màgics / Ajedrez Mágico", capacity: 35, schedules: ["19:00", "19:30", "20:00"] },
  { id: "art", name: "Art i Disseny Creatiu / Arte y Diseño Creativo", capacity: 28, schedules: ["19:00", "19:30", "20:00"] },
  { id: "mates", name: "Matemàtiques Divertides / Matemáticas Divertidas", capacity: 32, schedules: ["19:00", "19:30", "20:00"] },
  { id: "teatre", name: "Teatre i Expressió Corporal / Teatro y Expresión Corporal", capacity: 45, schedules: ["19:00", "19:30", "20:00"] },
  { id: "musica", name: "Música i Ritme Estelar / Música y Ritmo Estelar", capacity: 36, schedules: ["19:00", "19:30", "20:00"] }
];

// Firebase Web Config. 
// Can be loaded from Vite environment variables (VITE_FIREBASE_...) or fall back to automatic configuration.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "nit-de-les-estreles.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "nit-de-les-estreles",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "nit-de-les-estreles.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ""
};

let db = null;
let useMock = true;

// Dynamic firebase initialization supporting Firebase Hosting automatic parameters
export const initFirebase = (config) => {
  const finalConfig = config || (firebaseConfig.apiKey ? firebaseConfig : null);
  if (finalConfig && finalConfig.apiKey) {
    try {
      const app = getApps().length === 0 ? initializeApp(finalConfig) : getApps()[0];
      db = getFirestore(app);
      useMock = false;
      console.log("🔥 Connected to Firebase Firestore in Cloud!");
    } catch (error) {
      console.warn("⚠️ Failed to initialize real Firebase:", error);
    }
  } else {
    console.log("ℹ️ Using LocalStorage simulated database.");
  }
};

// Immediate init attempt with env variables if present
if (firebaseConfig.apiKey) {
  initFirebase();
}

// ---------------------------------------------------------
// SIMULATED DATABASE IMPLEMENTATION (LocalStorage Fallback)
// ---------------------------------------------------------
const initMockDB = () => {
  if (!localStorage.getItem("nde_settings")) {
    localStorage.setItem("nde_settings", JSON.stringify({
      registrationActive: true,
      placeholderText: "Les inscripcions per a la Nit de les Estreles es obriran el divendres a les 19:00. / Las inscripciones para la Nit de les Estreles se abrirán el viernes a las 19:00."
    }));
  }

  if (!localStorage.getItem("nde_activities")) {
    const activitiesMap = {};
    defaultActivities.forEach(act => {
      const slots = {};
      act.schedules.forEach(time => {
        const key = time.replace(":", "-");
        slots[key] = {
          time: time,
          capacity: act.capacity,
          attendees: []
        };
      });
      activitiesMap[act.id] = {
        id: act.id,
        name: act.name,
        slots: slots
      };
    });
    localStorage.setItem("nde_activities", JSON.stringify(activitiesMap));
  }

  if (!localStorage.getItem("nde_registrations")) {
    localStorage.setItem("nde_registrations", JSON.stringify([]));
  }
};

if (useMock) {
  initMockDB();
}

// Helper to notify mock listeners
const mockListeners = {
  settings: [],
  activities: [],
  registrations: []
};

const notifyMockListeners = (type) => {
  const data = JSON.parse(localStorage.getItem(`nde_${type}`));
  mockListeners[type].forEach(cb => cb(data));
};

// ---------------------------------------------------------
// UNIFIED DATABASE SERVICE LAYER
// ---------------------------------------------------------

export const dbService = {
  // Check if using simulated DB or real Firestore
  isMock: () => useMock,

  // 1. Listen to ON/OFF configurations
  listenToSettings: (callback) => {
    if (useMock) {
      mockListeners.settings.push(callback);
      // Immediate invoke
      const data = JSON.parse(localStorage.getItem("nde_settings"));
      callback(data);
      return () => {
        mockListeners.settings = mockListeners.settings.filter(cb => cb !== callback);
      };
    } else {
      const docRef = doc(db, "settings", "config");
      return onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
          callback(docSnap.data());
        } else {
          // If not exists, initialize
          const initial = {
            registrationActive: true,
            placeholderText: "Les inscripcions per a la Nit de les Estreles es obriran aviat. / Las inscripciones para la Nit de les Estreles se abrirán pronto."
          };
          setDoc(docRef, initial);
          callback(initial);
        }
      });
    }
  },

  // Update system ON/OFF state and configurations
  updateSettings: async (settingsObject) => {
    if (useMock) {
      const data = JSON.parse(localStorage.getItem("nde_settings"));
      const updated = { ...data, ...settingsObject };
      localStorage.setItem("nde_settings", JSON.stringify(updated));
      notifyMockListeners("settings");
      return true;
    } else {
      const docRef = doc(db, "settings", "config");
      await setDoc(docRef, settingsObject, { merge: true });
    }
  },

  // 2. Listen to Activities and Slots
  listenToActivities: (callback) => {
    if (useMock) {
      mockListeners.activities.push(callback);
      const data = JSON.parse(localStorage.getItem("nde_activities"));
      callback(Object.values(data));
      return () => {
        mockListeners.activities = mockListeners.activities.filter(cb => cb !== callback);
      };
    } else {
      const colRef = collection(db, "activities");
      return onSnapshot(colRef, (querySnap) => {
        const list = [];
        querySnap.forEach(docSnap => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        
        if (list.length === 0) {
          // Seed real Firestore with default activities if empty!
          console.log("🌱 Seeding Firestore with default activities...");
          defaultActivities.forEach(async act => {
            const slots = {};
            act.schedules.forEach(time => {
              const key = time.replace(":", "-");
              slots[key] = {
                time: time,
                capacity: act.capacity,
                attendees: []
              };
            });
            await setDoc(doc(db, "activities", act.id), {
              name: act.name,
              slots: slots
            });
          });
        } else {
          callback(list);
        }
      });
    }
  },

  // Update capacity of a specific slot
  updateActivityCapacity: async (activityId, timeSlotKey, newCapacity) => {
    if (useMock) {
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      if (activities[activityId] && activities[activityId].slots[timeSlotKey]) {
        activities[activityId].slots[timeSlotKey].capacity = Number(newCapacity);
        localStorage.setItem("nde_activities", JSON.stringify(activities));
        notifyMockListeners("activities");
        return true;
      }
      throw new Error("Activity or slot not found");
    } else {
      const docRef = doc(db, "activities", activityId);
      const fieldPath = `slots.${timeSlotKey}.capacity`;
      await updateDoc(docRef, {
        [fieldPath]: Number(newCapacity)
      });
    }
  },

  // 3. Register a student with strict transaction (concurrency-safe!)
  registerStudent: async (studentName, selectedFavorites, matchedSlots) => {
    const cleanedName = studentName.trim();
    if (useMock) {
      // Simulate real-world transaction in localStorage
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          const settings = JSON.parse(localStorage.getItem("nde_settings"));
          if (!settings.registrationActive) {
            return reject(new Error("REGISTRATION_CLOSED"));
          }

          const activities = JSON.parse(localStorage.getItem("nde_activities"));
          const registrations = JSON.parse(localStorage.getItem("nde_registrations"));

          // 1. Check double registration
          const isDouble = registrations.some(r => r.studentName.toLowerCase() === cleanedName.toLowerCase());
          if (isDouble) {
            return reject(new Error("DOUBLE_REGISTRATION"));
          }

          // 2. Validate capacities for all matched slots
          for (const match of matchedSlots) {
            const act = activities[match.activityId];
            const slotKey = match.time.replace(":", "-");
            const slot = act?.slots[slotKey];
            if (!slot) {
              return reject(new Error("SLOT_NOT_FOUND"));
            }
            if (slot.attendees.length >= slot.capacity) {
              return reject(new Error(`SLOT_FULL:${act.name}`));
            }
          }

          // 3. Commit changes (add attendee to each slot)
          matchedSlots.forEach(match => {
            const slotKey = match.time.replace(":", "-");
            activities[match.activityId].slots[slotKey].attendees.push(cleanedName);
          });

          // 4. Create registration record
          const newReg = {
            id: "reg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
            studentName: cleanedName,
            timestamp: new Date().toISOString(),
            selections: selectedFavorites,
            schedule: matchedSlots
          };
          registrations.push(newReg);

          localStorage.setItem("nde_activities", JSON.stringify(activities));
          localStorage.setItem("nde_registrations", JSON.stringify(registrations));

          notifyMockListeners("activities");
          notifyMockListeners("registrations");

          resolve(newReg);
        }, 800); // 800ms artificial network latency for premium feel spinner
      });
    } else {
      // REAL FIRESTORE CONCURRENCY-SAFE TRANSACTION!
      const registrationsCol = collection(db, "registrations");
      const registrationId = "reg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
      const newRegRef = doc(registrationsCol, registrationId);

      await runTransaction(db, async (transaction) => {
        // A. Verify if registration is still active
        const settingsRef = doc(db, "settings", "config");
        const settingsSnap = await transaction.get(settingsRef);
        if (settingsSnap.exists() && !settingsSnap.data().registrationActive) {
          throw new Error("REGISTRATION_CLOSED");
        }

        // B. Check for duplicate names (case-insensitive check would require query, 
        // but Firestore transactions require reading documents by reference.
        // For simple MVP duplicate detection inside transaction, we can read a unique student document,
        // or check recent registrations. Let's do a fast query check before the transaction,
        // or write a unique doc path like `students/{studentNameLower}` which locks duplicates perfectly!)
        const studentUniqueRef = doc(db, "registered_students", cleanedName.toLowerCase());
        const studentUniqueSnap = await transaction.get(studentUniqueRef);
        if (studentUniqueSnap.exists()) {
          throw new Error("DOUBLE_REGISTRATION");
        }

        // C. Read all activities for the matched slots
        const activityDocRefs = matchedSlots.map(m => doc(db, "activities", m.activityId));
        const activitySnaps = [];
        for (const ref of activityDocRefs) {
          activitySnaps.push(await transaction.get(ref));
        }

        // D. Validate capacity of each slot
        const updatedActivities = [];
        for (let i = 0; i < matchedSlots.length; i++) {
          const match = matchedSlots[i];
          const snap = activitySnaps[i];
          if (!snap.exists()) {
            throw new Error("SLOT_NOT_FOUND");
          }

          const actData = snap.data();
          const slotKey = match.time.replace(":", "-");
          const slot = actData.slots?.[slotKey];

          if (!slot) {
            throw new Error("SLOT_NOT_FOUND");
          }
          if (slot.attendees.length >= slot.capacity) {
            throw new Error(`SLOT_FULL:${actData.name}`);
          }

          // E. Append name to attendees array
          const newAttendees = [...slot.attendees, cleanedName];
          actData.slots[slotKey].attendees = newAttendees;
          updatedActivities.push({ ref: snap.ref, data: actData });
        }

        // F. Execute writes
        // 1. Mark student as registered (prevents duplicates)
        transaction.set(studentUniqueRef, { registered: true, timestamp: new Date().toISOString() });
        // 2. Update capacities in activities
        updatedActivities.forEach(item => {
          transaction.update(item.ref, { slots: item.data.slots });
        });
        // 3. Write registration audit record
        const newRegData = {
          studentName: cleanedName,
          timestamp: new Date().toISOString(),
          selections: selectedFavorites,
          schedule: matchedSlots
        };
        transaction.set(newRegRef, newRegData);
      });

      return { studentName: cleanedName, schedule: matchedSlots };
    }
  },

  // 4. Delete registration and free up capacities
  deleteRegistration: async (registrationId, studentName, matchedSlots) => {
    const cleanedName = studentName.trim();
    if (useMock) {
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      const registrations = JSON.parse(localStorage.getItem("nde_registrations"));

      // A. Remove registration
      const updatedRegs = registrations.filter(r => r.id !== registrationId);
      localStorage.setItem("nde_registrations", JSON.stringify(updatedRegs));

      // B. Remove student from slot attendees list
      matchedSlots.forEach(match => {
        const slotKey = match.time.replace(":", "-");
        const act = activities[match.activityId];
        if (act && act.slots[slotKey]) {
          act.slots[slotKey].attendees = act.slots[slotKey].attendees.filter(
            name => name.toLowerCase() !== cleanedName.toLowerCase()
          );
        }
      });

      localStorage.setItem("nde_activities", JSON.stringify(activities));
      notifyMockListeners("activities");
      notifyMockListeners("registrations");
      return true;
    } else {
      // REAL TRANSACTION TO DELETE REGISTRATION SAFE AND CLEAN!
      const regRef = doc(db, "registrations", registrationId);
      const studentUniqueRef = doc(db, "registered_students", cleanedName.toLowerCase());

      await runTransaction(db, async (transaction) => {
        // 1. READ phase: Read all activity snaps first
        const snaps = [];
        for (const match of matchedSlots) {
          const actRef = doc(db, "activities", match.activityId);
          const actSnap = await transaction.get(actRef);
          snaps.push({ match, actRef, snap: actSnap });
        }

        // 2. WRITE phase: Perform deletions
        // Delete student uniqueness lock
        transaction.delete(studentUniqueRef);
        // Delete registration record
        transaction.delete(regRef);

        // Update activity slots
        for (const item of snaps) {
          if (item.snap.exists()) {
            const actData = item.snap.data();
            const slotKey = item.match.time.replace(":", "-");
            if (actData.slots?.[slotKey]) {
              actData.slots[slotKey].attendees = actData.slots[slotKey].attendees.filter(
                name => name.toLowerCase() !== cleanedName.toLowerCase()
              );
              transaction.update(item.actRef, { slots: actData.slots });
            }
          }
        }
      });
    }
  },

  // 5. Listen to all registrations (sorted by newest first)
  listenToRegistrations: (callback) => {
    if (useMock) {
      mockListeners.registrations.push(callback);
      const data = JSON.parse(localStorage.getItem("nde_registrations"));
      // Sort by newest
      const sorted = [...data].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      callback(sorted);
      return () => {
        mockListeners.registrations = mockListeners.registrations.filter(cb => cb !== callback);
      };
    } else {
      const colRef = collection(db, "registrations");
      const q = query(colRef, orderBy("timestamp", "desc"));
      return onSnapshot(q, (querySnap) => {
        const list = [];
        querySnap.forEach(docSnap => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        callback(list);
      });
    }
  },

  // 6. Create a new activity/workshop
  createActivity: async (name, cap1900, cap1930, cap2000, times = ["19:00", "19:30", "20:00"]) => {
    // Generate clean slug ID from name
    const id = name.trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "act_" + Date.now();

    const t1 = times[0] || "19:00";
    const t2 = times[1] || "19:30";
    const t3 = times[2] || "20:00";

    const k1 = t1.replace(":", "-");
    const k2 = t2.replace(":", "-");
    const k3 = t3.replace(":", "-");

    const activityData = {
      name: name.trim(),
      slots: {
        [k1]: { time: t1, capacity: Number(cap1900), attendees: [] },
        [k2]: { time: t2, capacity: Number(cap1930), attendees: [] },
        [k3]: { time: t3, capacity: Number(cap2000), attendees: [] }
      }
    };

    if (useMock) {
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      if (activities[id]) {
        throw new Error("ACTIVITY_EXISTS");
      }
      activities[id] = { id, ...activityData };
      localStorage.setItem("nde_activities", JSON.stringify(activities));
      notifyMockListeners("activities");
      return { id, ...activityData };
    } else {
      const docRef = doc(db, "activities", id);
      await setDoc(docRef, activityData);
      return { id, ...activityData };
    }
  },

  // 7. Update activity/workshop name
  updateActivityName: async (activityId, newName) => {
    if (useMock) {
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      if (activities[activityId]) {
        activities[activityId].name = newName.trim();
        localStorage.setItem("nde_activities", JSON.stringify(activities));
        notifyMockListeners("activities");
        return true;
      }
      throw new Error("ACTIVITY_NOT_FOUND");
    } else {
      const docRef = doc(db, "activities", activityId);
      await updateDoc(docRef, { name: newName.trim() });
    }
  },

  // 8. Delete activity/workshop
  deleteActivity: async (activityId) => {
    if (useMock) {
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      const act = activities[activityId];
      if (act) {
        let hasAttendees = false;
        Object.values(act.slots || {}).forEach(slot => {
          if (slot.attendees && slot.attendees.length > 0) {
            hasAttendees = true;
          }
        });
        if (hasAttendees) {
          throw new Error("HAS_REGISTRATIONS");
        }
        delete activities[activityId];
        localStorage.setItem("nde_activities", JSON.stringify(activities));
        notifyMockListeners("activities");
        return true;
      }
      throw new Error("ACTIVITY_NOT_FOUND");
    }
  },

  // 9. Update slot times dynamically across settings, activities, and registrations
  updateSlotTimes: async (newTimes) => {
    if (useMock) {
      const settings = JSON.parse(localStorage.getItem("nde_settings"));
      const oldTimes = settings.slotTimes || ["19:00", "19:30", "20:00"];
      
      // Update settings
      settings.slotTimes = newTimes;
      localStorage.setItem("nde_settings", JSON.stringify(settings));

      // Update activities
      const activities = JSON.parse(localStorage.getItem("nde_activities"));
      Object.keys(activities).forEach(id => {
        const act = activities[id];
        const newSlots = {};
        
        // Map old slots chronologically to new times
        const oldSlots = Object.values(act.slots).sort((a, b) => a.time.localeCompare(b.time));
        newTimes.forEach((time, index) => {
          const key = time.replace(":", "-");
          const oldSlot = oldSlots[index] || { capacity: 30, attendees: [] };
          newSlots[key] = {
            time: time,
            capacity: oldSlot.capacity,
            attendees: oldSlot.attendees
          };
        });
        
        act.slots = newSlots;
      });
      localStorage.setItem("nde_activities", JSON.stringify(activities));

      // Update registrations
      const registrations = JSON.parse(localStorage.getItem("nde_registrations"));
      registrations.forEach(reg => {
        if (reg.schedule) {
          reg.schedule.forEach(slot => {
            const timeIndex = oldTimes.indexOf(slot.time);
            if (timeIndex !== -1 && newTimes[timeIndex]) {
              slot.time = newTimes[timeIndex];
            }
          });
        }
      });
      localStorage.setItem("nde_registrations", JSON.stringify(registrations));

      notifyMockListeners("settings");
      notifyMockListeners("activities");
      notifyMockListeners("registrations");
      return true;
    } else {
      const settingsRef = doc(db, "settings", "config");
      const activitiesCol = collection(db, "activities");
      const registrationsCol = collection(db, "registrations");

      // 1. Fetch activities and registrations outside transaction to get their IDs
      const activitiesSnap = await getDocs(activitiesCol);
      const activityIds = [];
      activitiesSnap.forEach(snap => activityIds.push(snap.id));

      const registrationsSnap = await getDocs(registrationsCol);
      const registrationIds = [];
      registrationsSnap.forEach(snap => registrationIds.push(snap.id));

      // 2. Start transaction
      await runTransaction(db, async (transaction) => {
        // A. Read settings
        const settingsSnap = await transaction.get(settingsRef);
        const oldTimes = settingsSnap.exists() && settingsSnap.data().slotTimes 
          ? settingsSnap.data().slotTimes 
          : ["19:00", "19:30", "20:00"];

        // B. Read all activities by reference
        const activitiesData = [];
        for (const id of activityIds) {
          const ref = doc(db, "activities", id);
          const snap = await transaction.get(ref);
          if (snap.exists()) {
            activitiesData.push({ ref, data: snap.data() });
          }
        }

        // C. Read all registrations by reference
        const registrationsData = [];
        for (const id of registrationIds) {
          const ref = doc(db, "registrations", id);
          const snap = await transaction.get(ref);
          if (snap.exists()) {
            registrationsData.push({ ref, data: snap.data() });
          }
        }

        // D. Perform Writes
        // 1. Update settings
        transaction.set(settingsRef, { slotTimes: newTimes }, { merge: true });

        // 2. Update activities slots
        activitiesData.forEach(item => {
          const newSlots = {};
          const oldSlots = Object.values(item.data.slots || {}).sort((a, b) => a.time.localeCompare(b.time));
          newTimes.forEach((time, index) => {
            const key = time.replace(":", "-");
            const oldSlot = oldSlots[index] || { capacity: 30, attendees: [] };
            newSlots[key] = {
              time: time,
              capacity: oldSlot.capacity,
              attendees: oldSlot.attendees
            };
          });
          transaction.update(item.ref, { slots: newSlots });
        });

        // 3. Update registrations schedules
        registrationsData.forEach(item => {
          const regData = item.data;
          let changed = false;
          if (regData.schedule) {
            regData.schedule.forEach(slot => {
              const timeIndex = oldTimes.indexOf(slot.time);
              if (timeIndex !== -1 && newTimes[timeIndex]) {
                slot.time = newTimes[timeIndex];
                changed = true;
              }
            });
          }
          if (changed) {
            transaction.update(item.ref, { schedule: regData.schedule });
          }
        });
      });
    }
  }
};
