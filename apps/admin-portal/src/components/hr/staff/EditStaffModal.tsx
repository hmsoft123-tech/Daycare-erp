"use client";

import { X } from "lucide-react";
import { toast } from "sonner";
import { ModalPortal } from "@/components/ui/modal-portal";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { SHIFT_LABEL, STAFF_STATUS_LABEL, type HrStaffDetail } from "@/lib/hr-staff-api";
import { useBranches } from "@/lib/hooks/use-branches";

const STATUS_OPTIONS = Object.entries(STAFF_STATUS_LABEL).map(([id, label]) => ({ id, label }));
const SHIFT_OPTIONS = Object.entries(SHIFT_LABEL).map(([id, label]) => ({ id, label }));

/** `PATCH /hr/staff/{id}` — only the fields that changed are sent. */
export function EditStaffModal({
  open,
  staff,
  onClose,
  onSaved,
}: {
  open: boolean;
  staff: HrStaffDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useApiClient();
  const { branches } = useBranches();

  const initial: Record<string, string> = {
    designation: staff.designation ?? "",
    salary: staff.salary != null ? String(staff.salary) : "",
    status: staff.status ?? "",
    branchId: staff.branchId ?? "",
    classroomId: staff.classroomId ?? "",
    shiftType: staff.shiftType ?? "",
    joiningDate: staff.joiningDate?.slice(0, 10) ?? "",
    probationEndDate: staff.probationEndDate?.slice(0, 10) ?? "",
    isSubstitutePool: staff.isSubstitutePool ? "true" : "",
    phone: staff.phone ?? "",
    address: staff.address ?? "",
    emergencyContactName: staff.emergencyContactName ?? "",
    emergencyContactPhone: staff.emergencyContactPhone ?? "",
  };

  return (
    <ModalPortal open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
        <div>
          <h2 className="font-heading text-lg font-bold text-heading">Edit employment details</h2>
          <p className="mt-1 text-sm text-muted">{staff.fullName}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {open && (
          <OpsForm
            key={staff.id}
            submitLabel="Save changes"
            fields={[
              { name: "designation", label: "Designation", defaultValue: initial.designation },
              { name: "salary", label: "Monthly salary", type: "number", min: 0, defaultValue: initial.salary },
              { name: "status", label: "Status", type: "select", options: STATUS_OPTIONS, defaultValue: initial.status },
              { name: "shiftType", label: "Shift", type: "select", options: SHIFT_OPTIONS, defaultValue: initial.shiftType },
              {
                name: "branchId",
                label: "Branch",
                type: "select",
                options: branches.map((b) => ({ id: b.code, label: b.name })),
                defaultValue: initial.branchId,
              },
              { name: "classroomId", label: "Classroom", defaultValue: initial.classroomId },
              { name: "joiningDate", label: "Joining date", type: "date", defaultValue: initial.joiningDate },
              { name: "probationEndDate", label: "Probation ends", type: "date", defaultValue: initial.probationEndDate },
              { name: "phone", label: "Phone", defaultValue: initial.phone },
              { name: "address", label: "Address", defaultValue: initial.address },
              { name: "emergencyContactName", label: "Emergency contact", defaultValue: initial.emergencyContactName },
              { name: "emergencyContactPhone", label: "Emergency phone", defaultValue: initial.emergencyContactPhone },
              { name: "isSubstitutePool", label: "In the substitute pool (can cover other classrooms)", type: "checkbox", defaultValue: initial.isSubstitutePool },
            ]}
            validate={(v) => ({
              salary: v.salary && Number(v.salary) < 0 ? "Cannot be negative" : undefined,
              // A new branch clears the classroom on the server, so ask for the new branch's classroom.
              classroomId:
                v.branchId !== initial.branchId && initial.classroomId && v.classroomId === initial.classroomId
                  ? "The new branch clears the classroom. Enter a classroom of the new branch, or leave it empty."
                  : undefined,
              probationEndDate:
                v.joiningDate && v.probationEndDate && v.probationEndDate < v.joiningDate
                  ? "Must be on or after the joining date"
                  : undefined,
            })}
            onSubmit={async (v) => {
              const body: Record<string, unknown> = {};
              for (const [k, val] of Object.entries(v)) {
                if (val === initial[k]) continue;
                if (k === "salary") body.salary = val === "" ? undefined : Number(val);
                else if (k === "isSubstitutePool") body.isSubstitutePool = val === "true";
                else body[k] = val || undefined;
              }
              if (!Object.keys(body).length) {
                onClose();
                return false;
              }
              if (
                (body.status === "TERMINATED" || body.status === "RESIGNED") &&
                !window.confirm(`Set ${staff.fullName} to ${String(body.status).toLowerCase()}? They drop out of payroll.`)
              ) {
                return false;
              }
              try {
                await api.patch(`/hr/staff/${staff.id}`, body);
                toast.success("Staff details updated");
                onSaved();
                onClose();
                return true;
              } catch (e) {
                toast.error(apiErrorMessage(e, "Could not update the staff member."));
                return false;
              }
            }}
          />
        )}
      </div>
    </ModalPortal>
  );
}
