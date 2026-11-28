import ModuleWorkspace from "@/components/modules/module-workspace";
export default function InventoryPage() {
  return <ModuleWorkspace title="Daftar Persediaan" description="Stok bersama seluruh tambak. Penambahan dan pengurangan dicatat sebagai mutasi." endpoint="/api/inventory"
    fields={[
      { name: "name", label: "Nama Barang", required: true },
      { name: "unit", label: "Satuan", required: true, placeholder: "kg, liter, pcs, karung..." },
      { name: "minimumStock", label: "Batas Minimum", type: "number", required: true },
    ]}
    columns={[
      { key: "name", label: "Nama Barang" }, { key: "currentStock", label: "Sisa Stok" },
      { key: "unit", label: "Satuan" }, { key: "minimumStock", label: "Batas Minimum" },
      { key: "isActive", label: "Status" },
    ]}
  />;
}
