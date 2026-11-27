import React, { useEffect, useState } from 'react';
import { PatientRecord } from '../types/usg';

interface PatientEntryModalProps {
  isOpen: boolean;
  patients: PatientRecord[];
  doctors: string[];
  nextInvoiceNo: number;
  onClose: () => void;
  onSavePatient: (patient: PatientRecord) => void;
  onUpdatePatient: (patient: PatientRecord) => void;
  onSelectPatient: (patient: PatientRecord) => void;
  onDeletePatient: (id: number) => void;
  onAddDoctor: (doctor: string) => { ok: boolean; index: number; message: string };
}

export const PatientEntryModal: React.FC<PatientEntryModalProps> = ({
  isOpen,
  patients,
  doctors,
  nextInvoiceNo,
  onClose,
  onSavePatient,
  onUpdatePatient,
  onSelectPatient,
  onDeletePatient,
  onAddDoctor,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [reportNo, setReportNo] = useState('');
  const [date, setDate] = useState('');
  const [gender, setGender] = useState('');
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [time, setTime] = useState('');
  const [referrals, setReferrals] = useState('');
  const [selectedDoctorIdx, setSelectedDoctorIdx] = useState('');
  const [newDoctorName, setNewDoctorName] = useState('');

  const resetForm = (invoiceOverride?: string) => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    setEditingId(null);
    setReportNo('');
    setDate(today);
    setGender('');
    setPatientName('');
    setAge('');
    setInvoiceNo(invoiceOverride ?? String(nextInvoiceNo));
    setInvoiceDate(today);
    setTime(now.toTimeString().slice(0, 8));
    setReferrals('');
    setSelectedDoctorIdx('');
  };

  useEffect(() => {
    if (isOpen && editingId === null) {
      if (!date) {
        resetForm(String(nextInvoiceNo));
      } else {
        setInvoiceNo(String(nextInvoiceNo));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, nextInvoiceNo]);

  if (!isOpen) return null;

  const startEditPatient = (p: PatientRecord) => {
    setEditingId(p.id);
    setReportNo(p.reportNo || '');
    setDate(p.date || '');
    setGender(p.gender || '');
    setPatientName(p.patientName || '');
    setAge(p.age || '');
    setInvoiceNo(p.invoiceNo || '');
    setInvoiceDate(p.invoiceDate || p.date || '');
    setTime(p.time || '');
    setReferrals(p.referrals || '');
    const docIdx = doctors.findIndex((d) => d === p.referrals);
    setSelectedDoctorIdx(docIdx > -1 ? String(docIdx) : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;
    const now = new Date();
    const invToUse = invoiceNo.trim() || String(nextInvoiceNo);

    if (editingId !== null) {
      const existing = patients.find((p) => p.id === editingId);
      const updated: PatientRecord = {
        id: editingId,
        reportNo: reportNo.trim() || existing?.reportNo || String(Date.now()).slice(-9),
        date,
        gender,
        patientName: patientName.trim(),
        age: age.trim(),
        invoiceNo: invToUse,
        invoiceDate,
        time: time || now.toTimeString().slice(0, 8),
        referrals: referrals.trim(),
        createdAt: existing?.createdAt || now.toISOString(),
      };
      onUpdatePatient(updated);
      resetForm(String(nextInvoiceNo));
      return;
    }

    const patient: PatientRecord = {
      id: Date.now(),
      reportNo: reportNo.trim() || String(Date.now()).slice(-9),
      date,
      gender,
      patientName: patientName.trim(),
      age: age.trim(),
      invoiceNo: invToUse,
      invoiceDate,
      time: time || now.toTimeString().slice(0, 8),
      referrals: referrals.trim(),
      createdAt: now.toISOString(),
    };
    onSavePatient(patient);
    resetForm(String((parseInt(invToUse, 10) || nextInvoiceNo) + 1));
  };

  const handleAddDoctorClick = () => {
    const name = newDoctorName.trim();
    if (!name) return;
    const res = onAddDoctor(name);
    if (res.ok) {
      setNewDoctorName('');
      setSelectedDoctorIdx(String(res.index));
      setReferrals(name);
    }
  };

  return (
    <div className="patient-entry-backdrop no-print" onClick={onClose}>
      <div className="patient-entry-card" onClick={(e) => e.stopPropagation()}>
        <div className="patient-entry-head">
          <h2>
            {editingId !== null ? 'Edit Patient & Invoice No' : 'Patient Entry & Selection'}
          </h2>
          <button type="button" className="patient-entry-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="patient-entry-body">
          <form onSubmit={handleSubmit}>
            <div className="patient-form-grid">
              {/* Row 1: Report No | Date | Invoice No (Invoice in Gender's spot) */}
              <div className="patient-form-field">
                <label>Report No</label>
                <input
                  value={reportNo}
                  onChange={(e) => setReportNo(e.target.value)}
                  placeholder="Auto generated"
                />
              </div>
              <div className="patient-form-field">
                <label>Date</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="patient-form-field">
                <label>
                  Invoice No{' '}
                  {editingId === null && (
                    <span style={{ color: '#059669', fontWeight: 600 }}>(Auto: #{nextInvoiceNo})</span>
                  )}
                </label>
                <input
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  placeholder={`Auto (${nextInvoiceNo})`}
                />
              </div>

              {/* Row 2: Patient Name | Age | Gender (Gender after Age) */}
              <div className="patient-form-field">
                <label>Patient Name *</label>
                <input
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  required
                  placeholder="Enter patient name"
                />
              </div>
              <div className="patient-form-field">
                <label>Age</label>
                <input value={age} onChange={(e) => setAge(e.target.value)} placeholder="e.g. 33 Years" />
              </div>
              <div className="patient-form-field">
                <label>Gender</label>
                <select value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Row 3: Invoice Date | Time */}
              <div className="patient-form-field">
                <label>Invoice Date</label>
                <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div className="patient-form-field">
                <label>Time</label>
                <input type="time" step="1" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>

              <div className="patient-form-field wide">
                <label>Referrals Details</label>
                <input
                  value={referrals}
                  onChange={(e) => setReferrals(e.target.value)}
                  placeholder="Select a doctor below or enter doctor name, degree and details"
                />
                <div className="doctor-tools">
                  <div className="patient-form-field">
                    <label htmlFor="ptDoctorList">Saved Doctor List</label>
                    <select
                      id="ptDoctorList"
                      value={selectedDoctorIdx}
                      onChange={(e) => {
                        const idx = e.target.value;
                        setSelectedDoctorIdx(idx);
                        if (idx !== '' && doctors[Number(idx)]) {
                          setReferrals(doctors[Number(idx)]);
                        }
                      }}
                    >
                      <option value="">Select Doctor</option>
                      {doctors.map((doc, i) => (
                        <option key={i} value={String(i)}>
                          {doc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="patient-form-field">
                    <label htmlFor="newDoctorName">Add New Doctor</label>
                    <input
                      id="newDoctorName"
                      value={newDoctorName}
                      onChange={(e) => setNewDoctorName(e.target.value)}
                      placeholder="Doctor name and degree"
                    />
                  </div>
                  <button type="button" className="act-btn save" onClick={handleAddDoctorClick}>
                    + Add Doctor
                  </button>
                </div>
                <div className="doctor-help">
                  ডাক্তার তালিকায় যোগ করলে পরবর্তীতে যেকোনো রোগীর Referrals Details-এ নির্বাচন করতে পারবে।
                </div>
              </div>
            </div>

            <div className="patient-entry-actions">
              {editingId !== null && (
                <button
                  type="button"
                  className="act-btn"
                  style={{ background: '#475569' }}
                  onClick={() => resetForm()}
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                className="act-btn"
                style={{ background: '#64748b' }}
                onClick={() => resetForm()}
              >
                Clear Form
              </button>
              <button type="submit" className="act-btn save">
                {editingId !== null ? 'Update Patient' : 'Save Patient'}
              </button>
            </div>
          </form>

          <div className="patient-list-wrap">
            <strong style={{ fontSize: '14px' }}>Saved Patients</strong>
            <div>
              {!patients.length ? (
                <div style={{ padding: '12px 0', color: '#64748b', fontSize: '12px' }}>
                  No patient saved yet.
                </div>
              ) : (
                patients.map((p) => (
                  <div className="patient-list-row" key={p.id}>
                    <div>
                      <strong>{p.patientName}</strong>
                      <span style={{ color: '#64748b' }}>
                        {p.age || ''}
                        {p.gender ? ` • ${p.gender}` : ''}
                        {p.invoiceNo ? ` • Invoice: ${p.invoiceNo}` : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <button type="button" className="act-btn save" onClick={() => onSelectPatient(p)}>
                        Use
                      </button>
                      <button
                        type="button"
                        className="act-btn"
                        style={{ background: '#0284c7', borderColor: '#0284c7', color: '#fff' }}
                        onClick={() => startEditPatient(p)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="act-btn"
                        style={{ color: '#fecaca' }}
                        onClick={() => {
                          if (editingId === p.id) resetForm();
                          onDeletePatient(p.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
