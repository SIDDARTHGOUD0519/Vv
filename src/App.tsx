import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BackupPage } from './components/BackupPage';
import { BottomNav } from './components/BottomNav';
import { BusinessDashboard } from './components/BusinessDashboard';
import { BusinessSettingsPage } from './components/BusinessSettingsPage';
import { CustomerIndexPage } from './components/CustomerIndexPage';
import { CustomerKathaPage } from './components/CustomerKathaPage';
import { CustomTableBuilder } from './components/CustomTableBuilder';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './components/HomePage';
import { ProfilePage } from './components/ProfilePage';
import { ReportsPage } from './components/ReportsPage';
import { TransactionsPage } from './components/TransactionsPage';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { auth } from './lib/firebase';
import {
  addTableRow,
  addTransaction,
  consumePendingSignupProfile,
  createBusiness,
  createCustomer,
  createCustomTable,
  deleteBusinessCascade,
  deleteCustomerCascade,
  deleteCustomTableCascade,
  ensureUserProfile,
  getUserProfile,
  makeId,
  normalizeUsername,
  subscribeBusinesses,
  subscribeCustomers,
  subscribeTableRows,
  subscribeTables,
  subscribeTransactions,
  updateCustomTableMeta,
} from './lib/firestoreService';
import {
  computeColumnTotal,
  formatCurrency,
  getTodayIsoDate,
} from './lib/formulaEngine';
import type {
  AppScreen,
  Business,
  Customer,
  CustomTable,
  CustomTableRow,
  TableColumn,
  TransactionRecord,
  UserProfile,
  VoiceInterpretResponse,
} from './types';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Navigation & Selection State
  const [screen, setScreen] = useState<AppScreen>('home');
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessesLoading, setBusinessesLoading] = useState(true);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [tables, setTables] = useState<CustomTable[]>([]);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [activeTableRows, setActiveTableRows] = useState<CustomTableRow[]>([]);

  // Voice AI State
  const [isListening, setIsListening] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');
  const [assistantMessage, setAssistantMessage] = useState('');
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Toast notifications
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          let prof = await getUserProfile(user.uid);
          if (!prof) {
            const draft = consumePendingSignupProfile(user.email);
            prof = await ensureUserProfile({
              uid: user.uid,
              fullName: draft?.fullName || user.displayName || 'Business Owner',
              username:
                draft?.username ||
                normalizeUsername(user.email?.split('@')[0] || `user_${user.uid.slice(0, 6)}`),
              email: draft?.email || user.email || '',
              mobile: draft?.mobile || user.phoneNumber || '',
            });
          }
          setProfile(prof);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setBusinesses([]);
        setActiveBusinessId(null);
        setActiveCustomerId(null);
        setActiveTableId(null);
        setScreen('home');
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const verifiedUid = firebaseUser ? firebaseUser.uid : null;

  // Subscribe to user's businesses
  useEffect(() => {
    if (!verifiedUid) {
      setBusinesses([]);
      setBusinessesLoading(false);
      return;
    }
    setBusinessesLoading(true);
    const unsub = subscribeBusinesses(verifiedUid, (list) => {
      setBusinesses(list);
      setBusinessesLoading(false);
    });
    return () => unsub();
  }, [verifiedUid]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) || null,
    [businesses, activeBusinessId]
  );

  // Subscribe to active business subcollections (strict business-wise isolation!)
  useEffect(() => {
    if (!verifiedUid || !activeBusinessId) {
      setCustomers([]);
      setTransactions([]);
      setTables([]);
      return;
    }
    const unsubCust = subscribeCustomers(verifiedUid, activeBusinessId, setCustomers);
    const unsubTx = subscribeTransactions(verifiedUid, activeBusinessId, setTransactions);
    const unsubTbl = subscribeTables(verifiedUid, activeBusinessId, setTables);
    return () => {
      unsubCust();
      unsubTx();
      unsubTbl();
    };
  }, [verifiedUid, activeBusinessId]);

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === activeCustomerId) || null,
    [customers, activeCustomerId]
  );

  const activeTable = useMemo(
    () => tables.find((t) => t.id === activeTableId) || null,
    [tables, activeTableId]
  );

  useEffect(() => {
    if (!verifiedUid || !activeBusinessId || !activeTableId) {
      setActiveTableRows([]);
      return;
    }
    const unsub = subscribeTableRows(verifiedUid, activeBusinessId, activeTableId, setActiveTableRows);
    return () => unsub();
  }, [verifiedUid, activeBusinessId, activeTableId]);

  // Helper: speak text via Gemini TTS with browser speechSynthesis fallback
  const speakReply = async (text: string) => {
    if (!text || !firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: text.slice(0, 450) }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string };
        if (data.audioBase64) {
          const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
          await audio.play();
          return;
        }
      }
    } catch {
      // fall through to Web Speech API
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = profile?.preferredLanguage || 'en-IN';
      window.speechSynthesis.speak(utter);
    }
  };

  // Helper: match name fuzzily (case-insensitive)
  const findBusinessByName = (name?: string): Business | undefined => {
    if (!name) return undefined;
    const q = name.trim().toLowerCase();
    return (
      businesses.find((b) => b.name.toLowerCase() === q) ||
      businesses.find((b) => b.name.toLowerCase().includes(q) || q.includes(b.name.toLowerCase()))
    );
  };

  const findCustomerByName = (name?: string): Customer | undefined => {
    if (!name) return activeCustomer || undefined;
    const q = name.trim().toLowerCase();
    return (
      customers.find((c) => c.name.toLowerCase() === q) ||
      customers.find((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()))
    );
  };

  // Execute parsed Gemini voice intent
  const executeVoiceIntent = async (parsed: VoiceInterpretResponse) => {
    if (!verifiedUid) return;

    let reply = parsed.spokenResponse || 'Done.';

    if (parsed.needsConfirmation || parsed.intent === 'DELETE_CONFIRM_REQUIRED') {
      const targetType = (parsed.deleteTargetType || '').toLowerCase();
      const targetName = parsed.deleteTargetName || parsed.customerName || parsed.businessName || parsed.tableName || '';
      setPendingConfirmAction({
        label:
          parsed.clarificationQuestion ||
          `Are you sure you want to delete ${targetType || 'item'} "${targetName}"?`,
        run: async () => {
          if (targetType.includes('business')) {
            const biz = findBusinessByName(targetName) || activeBusiness;
            if (biz) {
              await deleteBusinessCascade(verifiedUid, biz.id);
              if (activeBusinessId === biz.id) {
                setActiveBusinessId(null);
                setScreen('home');
              }
              showToast(`Deleted "${biz.name}"`);
            }
          } else if (targetType.includes('customer') && activeBusiness) {
            const cust = findCustomerByName(targetName);
            if (cust) {
              await deleteCustomerCascade(verifiedUid, activeBusiness.id, cust.id);
              if (activeCustomerId === cust.id) {
                setActiveCustomerId(null);
                setScreen('customer_index');
              }
              showToast(`Deleted "${cust.name}"`);
            }
          } else if (targetType.includes('table') && activeBusiness && activeTable) {
            await deleteCustomTableCascade(verifiedUid, activeBusiness.id, activeTable.id);
            setActiveTableId(null);
            showToast(`Deleted "${activeTable.name}"`);
          }
          setPendingConfirmAction(null);
          setAssistantMessage('Deleted successfully.');
        },
      });
      setAssistantMessage(parsed.clarificationQuestion || reply);
      setVoiceDrawerOpen(true);
      void speakReply(parsed.clarificationQuestion || reply);
      return;
    }

    switch (parsed.intent) {
      case 'CREATE_BUSINESS': {
        const bName = parsed.businessName?.trim();
        if (!bName) {
          reply = 'Please tell me the name of the new business.';
          break;
        }
        const created = await createBusiness(verifiedUid, {
          name: bName,
          category: parsed.businessCategory || 'Retail',
        });
        setActiveBusinessId(created.id);
        setActiveCustomerId(null);
        setActiveTableId(null);
        setScreen('business_dashboard');
        showToast(`Created "${created.name}"`);
        break;
      }

      case 'OPEN_BUSINESS': {
        const biz = findBusinessByName(parsed.businessName);
        if (!biz) {
          reply = `I could not find "${parsed.businessName}". Please choose a business or create a new one.`;
        } else {
          setActiveBusinessId(biz.id);
          setActiveCustomerId(null);
          setActiveTableId(null);
          setScreen('business_dashboard');
        }
        break;
      }

      case 'LIST_BUSINESSES': {
        setActiveBusinessId(null);
        setScreen('home');
        reply =
          businesses.length > 0
            ? `You have ${businesses.length} business(es): ${businesses.map((b) => b.name).join(', ')}.`
            : 'You do not have any businesses yet. Say "Create new business" to add one.';
        break;
      }

      case 'ADD_CUSTOMER': {
        if (!activeBusiness) {
          reply = 'Please open a business first before adding a customer.';
          break;
        }
        const cName = parsed.customerName?.trim();
        if (!cName) {
          reply = 'What is the new customer’s name?';
          break;
        }
        const existing = findCustomerByName(cName);
        if (existing && existing.name.toLowerCase() === cName.toLowerCase()) {
          reply = `${existing.name} already exists on Page #${existing.pageNumber}.`;
          break;
        }
        const created = await createCustomer(verifiedUid, activeBusiness.id, {
          name: cName,
          mobile: parsed.customerMobile || '',
          address: parsed.customerAddress || '',
        });
        setActiveCustomerId(created.id);
        setScreen('customer_katha');
        showToast(`Added customer "${created.name}" (Page #${created.pageNumber})`);
        break;
      }

      case 'OPEN_CUSTOMER': {
        if (!activeBusiness) {
          reply = 'Please open a business first to view customers.';
          break;
        }
        const cust = findCustomerByName(parsed.customerName);
        if (!cust) {
          reply = `Customer "${parsed.customerName}" was not found in ${activeBusiness.name}.`;
        } else {
          setActiveCustomerId(cust.id);
          setScreen('customer_katha');
        }
        break;
      }

      case 'GET_CUSTOMER_INFO': {
        if (!activeBusiness) {
          reply = 'Please select a business first.';
          break;
        }
        const cust = findCustomerByName(parsed.customerName);
        if (!cust) {
          reply = `Customer "${parsed.customerName}" not found in ${activeBusiness.name}.`;
        } else {
          reply = `${cust.name} (Page #${cust.pageNumber}) mobile number is ${cust.mobile || 'not saved'}. Total Baki is ${formatCurrency(cust.totalBaki)}.`;
        }
        break;
      }

      case 'ADD_TRANSACTION': {
        if (!activeBusiness) {
          reply = 'Please open a business first to record a transaction.';
          break;
        }
        const amount = Number(parsed.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          reply = 'Please tell me the exact amount in rupees.';
          break;
        }
        const txType = parsed.transactionType || 'credit';
        let targetCust: Customer | undefined;
        if (txType === 'credit' || txType === 'payment') {
          targetCust = findCustomerByName(parsed.customerName);
          if (!targetCust) {
            reply = `Which customer in ${activeBusiness.name} is this entry for?`;
            break;
          }
        }
        await addTransaction(verifiedUid, activeBusiness.id, {
          customerId: targetCust?.id || '',
          customerName: targetCust?.name || '',
          date: getTodayIsoDate(),
          description:
            parsed.description ||
            (txType === 'credit' ? 'Stock' : txType === 'payment' ? 'Payment' : txType === 'sale' ? 'Cash Sale' : 'Expense'),
          type: txType,
          amount,
        });
        if (targetCust) {
          setActiveCustomerId(targetCust.id);
          setScreen('customer_katha');
        }
        showToast(`Recorded ${formatCurrency(amount)} (${txType})`);
        break;
      }

      case 'GET_BALANCE': {
        if (!activeBusiness) {
          reply = 'Please select a business first.';
          break;
        }
        if (parsed.customerName || activeCustomer) {
          const cust = findCustomerByName(parsed.customerName);
          if (!cust) {
            reply = `Customer "${parsed.customerName}" was not found in ${activeBusiness.name}.`;
          } else {
            reply = `${cust.name}'s total Baki is ${formatCurrency(cust.totalBaki)}.`;
          }
        } else {
          const total = customers.reduce((s, c) => s + (c.totalBaki || 0), 0);
          reply = `${activeBusiness.name} total outstanding Baki is ${formatCurrency(total)}.`;
        }
        break;
      }

      case 'GET_TODAY_SALES': {
        if (!activeBusiness) {
          reply = 'Please select a business first.';
          break;
        }
        const today = getTodayIsoDate();
        const todayTotal = transactions
          .filter((t) => t.date === today && (t.type === 'sale' || t.type === 'credit'))
          .reduce((s, t) => s + t.amount, 0);
        reply = `Today's sales in ${activeBusiness.name} are ${formatCurrency(todayTotal)}.`;
        break;
      }

      case 'CREATE_TABLE': {
        if (!activeBusiness) {
          reply = 'Please open a business first to create a table.';
          break;
        }
        const colNames =
          parsed.columns && parsed.columns.length > 0
            ? parsed.columns
            : ['Date', 'Item Name', 'Quantity', 'Amount'];
        const cols: TableColumn[] = colNames.map((name) => {
          const lower = name.toLowerCase();
          return {
            id: makeId('col'),
            name,
            type: lower.includes('date')
              ? 'date'
              : lower.includes('amount') || lower.includes('price') || lower.includes('total')
              ? 'currency'
              : lower.includes('qty') || lower.includes('quantity')
              ? 'number'
              : 'text',
          };
        });
        const created = await createCustomTable(verifiedUid, activeBusiness.id, {
          customerId: activeCustomer?.id || '',
          name: parsed.tableName || 'Custom Table',
          columns: cols,
        });
        setActiveTableId(created.id);
        setScreen('custom_tables');
        showToast(`Created table "${created.name}"`);
        break;
      }

      case 'ADD_COLUMNS': {
        if (!activeBusiness || !activeTable) {
          reply = 'Please open a custom table first to add columns.';
          break;
        }
        const newNames = parsed.columns || [];
        if (newNames.length === 0) {
          reply = 'Tell me which column names to add.';
          break;
        }
        const added: TableColumn[] = newNames.map((name) => {
          const lower = name.toLowerCase();
          return {
            id: makeId('col'),
            name,
            type: lower.includes('date')
              ? 'date'
              : lower.includes('amount') || lower.includes('price') || lower.includes('total')
              ? 'currency'
              : lower.includes('qty') || lower.includes('quantity')
              ? 'number'
              : 'text',
          };
        });
        await updateCustomTableMeta(verifiedUid, activeBusiness.id, activeTable.id, {
          name: activeTable.name,
          description: activeTable.description,
          columns: [...activeTable.columns, ...added],
        });
        showToast(`Added ${added.length} column(s).`);
        break;
      }

      case 'ADD_ROW': {
        if (!activeBusiness || !activeTable) {
          reply = 'Please open a custom table first to add a row.';
          break;
        }
        let parsedCells: Record<string, string | number> = {};
        if (parsed.rowValuesJson) {
          try {
            const rawObj = JSON.parse(parsed.rowValuesJson) as Record<string, string | number>;
            for (const [k, v] of Object.entries(rawObj)) {
              const col = activeTable.columns.find((c) => c.name.toLowerCase() === k.toLowerCase());
              if (col) parsedCells[col.id] = v;
            }
          } catch {
            // ignore
          }
        }
        if (parsed.amount && !Object.keys(parsedCells).length) {
          const amtCol =
            activeTable.columns.find((c) => c.type === 'currency') ||
            activeTable.columns[activeTable.columns.length - 1];
          if (amtCol) parsedCells[amtCol.id] = parsed.amount;
        }
        const dateCol = activeTable.columns.find((c) => c.type === 'date');
        if (dateCol && !parsedCells[dateCol.id]) {
          parsedCells[dateCol.id] = getTodayIsoDate();
        }
        await addTableRow(
          verifiedUid,
          activeBusiness.id,
          activeTable.id,
          activeTableRows.length + 1,
          parsedCells
        );
        showToast('Added new row to table.');
        break;
      }

      case 'CALCULATE_TOTAL': {
        if (!activeTable) {
          reply = 'Open a custom table first so I can calculate its column total.';
          break;
        }
        const targetCol =
          activeTable.columns.find(
            (c) => parsed.cellColumn && c.name.toLowerCase().includes(parsed.cellColumn.toLowerCase())
          ) ||
          activeTable.columns.find((c) => c.type === 'currency' || c.type === 'formula') ||
          activeTable.columns[activeTable.columns.length - 1];
        if (!targetCol) {
          reply = 'No numeric column found in this table.';
        } else {
          const total = computeColumnTotal(targetCol, activeTable.columns, activeTableRows);
          reply = `Total for ${targetCol.name} in ${activeTable.name} is ${formatCurrency(total)}.`;
        }
        break;
      }

      case 'NAVIGATE': {
        const target = (parsed.targetScreen || '').toLowerCase();
        if (target === 'home') {
          setActiveBusinessId(null);
          setScreen('home');
        } else if (target === 'reports') setScreen('reports');
        else if (target === 'backup') setScreen('backup');
        else if (target === 'profile') setScreen('profile');
        else if (activeBusiness) {
          if (target.includes('customer_index')) setScreen('customer_index');
          else if (target.includes('table')) setScreen('custom_tables');
          else if (target.includes('transaction')) setScreen('transactions');
          else if (target.includes('setting')) setScreen('business_settings');
          else setScreen('business_dashboard');
        } else {
          reply = 'Please select a business first.';
        }
        break;
      }

      case 'CLARIFY':
        reply = parsed.clarificationQuestion || reply;
        break;

      default:
        break;
    }

    setAssistantMessage(reply);
    setVoiceDrawerOpen(true);
    void speakReply(reply);
  };

  const formatVoiceError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : fallback;
    if (raw.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number }; message?: string };
        const msg = parsed.error?.message || parsed.message;
        if (parsed.error?.code === 503 || (msg && msg.toLowerCase().includes('high demand'))) {
          return 'Voice AI is temporarily busy due to high server demand. Please try again in a few seconds.';
        }
        if (msg) return msg;
      } catch {
        // ignore JSON parse failure
      }
    }
    return raw || fallback;
  };

  // Send transcript text to Gemini /api/voice/interpret
  const processTranscriptCommand = async (transcript: string) => {
    if (!firebaseUser) return;
    setLastTranscript(transcript);
    setIsProcessingVoice(true);
    setPendingConfirmAction(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/voice/interpret', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          transcript,
          preferredLanguage: profile?.preferredLanguage || 'te-IN',
          context: {
            currentScreen: screen,
            businesses: businesses.map((b) => ({ id: b.id, name: b.name, category: b.category })),
            activeBusiness: activeBusiness
              ? { id: activeBusiness.id, name: activeBusiness.name, category: activeBusiness.category }
              : null,
            customers: customers.map((c) => ({
              id: c.id,
              name: c.name,
              mobile: c.mobile,
              pageNumber: c.pageNumber,
              totalBaki: c.totalBaki,
            })),
            activeCustomer: activeCustomer
              ? { id: activeCustomer.id, name: activeCustomer.name, totalBaki: activeCustomer.totalBaki }
              : null,
            activeTable: activeTable
              ? { id: activeTable.id, name: activeTable.name, columns: activeTable.columns.map((c) => c.name) }
              : null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice command interpretation failed.');
      }
      await executeVoiceIntent(data as VoiceInterpretResponse);
    } catch (err) {
      const msg = formatVoiceError(err, 'Unable to process voice command.');
      setAssistantMessage(msg);
      setVoiceDrawerOpen(true);
      showToast(msg, 'error');
    } finally {
      setIsProcessingVoice(false);
    }
  };

  // Start / Stop real microphone audio recording -> Gemini transcribe -> interpret
  const toggleVoiceRecording = async () => {
    if (isListening) {
      mediaRecorderRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceDrawerOpen(true);
      setAssistantMessage('Microphone recording is unavailable in this browser. Type your command below!');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (!firebaseUser) return;
        if (blob.size < 200) {
          setAssistantMessage('Recording was too short. Please tap the mic, speak your command, then tap stop.');
          setVoiceDrawerOpen(true);
          return;
        }

        setIsProcessingVoice(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const resStr = typeof reader.result === 'string' ? reader.result : '';
              const commaIdx = resStr.indexOf(',');
              resolve(commaIdx >= 0 ? resStr.slice(commaIdx + 1) : resStr);
            };
            reader.onerror = () => reject(new Error('Failed to read audio recording.'));
            reader.readAsDataURL(blob);
          });

          const token = await firebaseUser.getIdToken();
          const trRes = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: recorder.mimeType || 'audio/webm',
              languageHint: profile?.preferredLanguage || 'te-IN',
            }),
          });
          const trData = (await trRes.json()) as { transcript?: string; error?: string };
          if (!trRes.ok) {
            throw new Error(trData.error || 'Audio transcription failed.');
          }
          const transcript = (trData.transcript || '').trim();
          if (!transcript) {
            setAssistantMessage('Could not hear clearly. Please speak again or type your command.');
            setVoiceDrawerOpen(true);
            setIsProcessingVoice(false);
            return;
          }
          await processTranscriptCommand(transcript);
        } catch (err) {
          const msg = formatVoiceError(err, 'Voice processing failed.');
          setAssistantMessage(msg);
          setVoiceDrawerOpen(true);
          showToast(msg, 'error');
          setIsProcessingVoice(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsListening(true);
      setAssistantMessage('');
      setLastTranscript('');
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access or type your command below.'
          : 'Could not access microphone.';
      setAssistantMessage(msg);
      setVoiceDrawerOpen(true);
      showToast(msg, 'error');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B1120] text-white flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-300 font-medium">Loading VAANIKHATA AI...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthScreen
        pendingVerificationUser={null}
        onVerificationComplete={async () => {
          if (auth.currentUser) {
            const prof = await getUserProfile(auth.currentUser.uid);
            setProfile(prof);
          }
        }}
      />
    );
  }

  const handleBottomNavSelect = (tab: 'home' | 'reports' | 'backup' | 'profile') => {
    if (tab === 'home') {
      setActiveBusinessId(null);
      setActiveCustomerId(null);
      setActiveTableId(null);
      setScreen('home');
    } else if (tab === 'reports') {
      setScreen('reports');
    } else if (tab === 'backup') {
      setScreen('backup');
    } else if (tab === 'profile') {
      setScreen('profile');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7F6] text-slate-900">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
              toast.type === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        </div>
      )}

      {screen === 'home' && (
        <HomePage
          uid={firebaseUser.uid}
          businesses={businesses}
          loading={businessesLoading}
          isListening={isListening}
          isProcessingVoice={isProcessingVoice}
          onVoiceClick={toggleVoiceRecording}
          onOpenBusiness={(biz) => {
            setActiveBusinessId(biz.id);
            setActiveCustomerId(null);
            setActiveTableId(null);
            setScreen('business_dashboard');
          }}
          onOpenSettings={() => setScreen('profile')}
          onToast={showToast}
        />
      )}

      {screen === 'business_dashboard' && activeBusiness && (
        <BusinessDashboard
          business={activeBusiness}
          customers={customers}
          transactions={transactions}
          onBack={() => {
            setActiveBusinessId(null);
            setScreen('home');
          }}
          onNavigate={(next) => {
            if (next === 'custom_tables') {
              setActiveCustomerId(null);
              setActiveTableId(null);
            }
            setScreen(next);
          }}
        />
      )}

      {screen === 'customer_index' && activeBusiness && (
        <CustomerIndexPage
          uid={firebaseUser.uid}
          business={activeBusiness}
          customers={customers}
          onBack={() => setScreen('business_dashboard')}
          onOpenCustomer={(cust) => {
            setActiveCustomerId(cust.id);
            setScreen('customer_katha');
          }}
          onOpenManageTables={() => {
            setActiveCustomerId(null);
            setActiveTableId(null);
            setScreen('custom_tables');
          }}
          onToast={showToast}
        />
      )}

      {screen === 'customer_katha' && activeBusiness && activeCustomer && (
        <CustomerKathaPage
          uid={firebaseUser.uid}
          business={activeBusiness}
          customer={activeCustomer}
          transactions={transactions}
          customerTables={tables.filter((t) => t.customerId === activeCustomer.id)}
          onBack={() => {
            setActiveCustomerId(null);
            setScreen('customer_index');
          }}
          onOpenTableBuilder={(tbl) => {
            setActiveTableId(tbl?.id || null);
            setScreen('custom_tables');
          }}
          onExecuteVoiceCommand={processTranscriptCommand}
          onStartVoiceRecording={toggleVoiceRecording}
          onToast={showToast}
        />
      )}

      {screen === 'custom_tables' && activeBusiness && (
        <CustomTableBuilder
          uid={firebaseUser.uid}
          business={activeBusiness}
          customer={activeCustomer}
          tables={tables}
          selectedTable={activeTable}
          onSelectTable={(tbl) => setActiveTableId(tbl?.id || null)}
          onBack={() => {
            setActiveTableId(null);
            setScreen(activeCustomer ? 'customer_katha' : 'business_dashboard');
          }}
          onToast={showToast}
        />
      )}

      {screen === 'transactions' && activeBusiness && (
        <TransactionsPage
          uid={firebaseUser.uid}
          business={activeBusiness}
          customers={customers}
          transactions={transactions}
          onBack={() => setScreen('business_dashboard')}
          onToast={showToast}
        />
      )}

      {screen === 'reports' && (
        <ReportsPage
          business={activeBusiness}
          businesses={businesses}
          customers={customers}
          transactions={transactions}
          tables={tables}
          onBack={() => setScreen(activeBusiness ? 'business_dashboard' : 'home')}
          onSelectBusiness={(biz) => setActiveBusinessId(biz.id)}
        />
      )}

      {screen === 'business_settings' && activeBusiness && (
        <BusinessSettingsPage
          uid={firebaseUser.uid}
          business={activeBusiness}
          onBack={() => setScreen('business_dashboard')}
          onDeleted={() => {
            setActiveBusinessId(null);
            setScreen('home');
          }}
          onToast={showToast}
        />
      )}

      {screen === 'backup' && (
        <BackupPage
          uid={firebaseUser.uid}
          onBack={() => setScreen(activeBusiness ? 'business_dashboard' : 'home')}
          onToast={showToast}
        />
      )}

      {screen === 'profile' && (
        <ProfilePage
          profile={profile}
          uid={firebaseUser.uid}
          onBack={() => setScreen(activeBusiness ? 'business_dashboard' : 'home')}
          onProfileUpdated={(updated) => setProfile(updated)}
          onToast={showToast}
        />
      )}

      <VoiceAssistantBar
        showFloatingMic={screen !== 'home'}
        isListening={isListening}
        isProcessing={isProcessingVoice}
        drawerOpen={voiceDrawerOpen}
        lastTranscript={lastTranscript}
        assistantMessage={assistantMessage}
        pendingConfirmLabel={pendingConfirmAction?.label || null}
        onToggleRecording={toggleVoiceRecording}
        onOpenDrawer={() => setVoiceDrawerOpen(true)}
        onCloseDrawer={() => setVoiceDrawerOpen(false)}
        onSubmitTextCommand={processTranscriptCommand}
        onConfirmAction={async () => {
          if (pendingConfirmAction) await pendingConfirmAction.run();
        }}
        onCancelAction={() => {
          setPendingConfirmAction(null);
          setAssistantMessage('Cancelled.');
        }}
      />

      <BottomNav currentScreen={screen} onSelect={handleBottomNavSelect} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
