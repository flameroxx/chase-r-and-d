class CreatePortal < ActiveRecord::Migration[8.1]
  def change
    create_table :suppliers do |t|
      t.string :public_id, null: false, index: { unique: true }
      t.string :name, null: false, index: { unique: true }
      t.integer :lock_version, null: false, default: 0
      t.boolean :contract_workflow, null: false, default: false
      t.integer :pilot_days, null: false, default: 15
      t.timestamps
    end

    create_table :users do |t|
      t.string :email, null: false, index: { unique: true }
      t.string :encrypted_password, null: false
      t.references :supplier, foreign_key: true
      t.boolean :admin, null: false, default: false
      t.boolean :enabled, null: false, default: true
      t.timestamps
    end
    add_check_constraint :users,
      "(admin = TRUE AND supplier_id IS NULL) OR (admin = FALSE AND supplier_id IS NOT NULL)",
      name: "user_has_one_role"

    create_table :purchase_orders do |t|
      t.references :supplier, null: false, foreign_key: true
      t.string :number, limit: 100
      t.json :comparison
      t.string :description
      t.timestamps
      t.index [:supplier_id, :number], unique: true
    end

    create_table :products do |t|
      t.string :public_id, null: false, index: { unique: true }
      t.references :supplier, null: false, foreign_key: true
      t.references :purchase_order, null: false, foreign_key: true
      t.string :creator, null: false
      t.json :source_fields
      t.timestamps
    end

    create_table :revisions do |t|
      t.references :owner, polymorphic: true, null: false
      t.string :field, null: false, limit: 64
      t.integer :version, null: false
      t.text :value, null: false
      t.string :author, null: false
      t.timestamps precision: 6
      t.index [:owner_type, :owner_id, :field, :version], unique: true, name: "unique_field_version"
    end
    add_check_constraint :revisions, "version > 0", name: "positive_version"

    create_table :drops do |t|
      t.string :public_id, null: false, index: { unique: true }
      t.integer :version, null: false, default: 1
      t.integer :position, null: false, default: 0
      t.json :payload, null: false
      t.timestamps
    end

    create_table :drop_accesses do |t|
      t.references :supplier, null: false, foreign_key: true
      t.references :drop, null: false, foreign_key: true
      t.index [:supplier_id, :drop_id], unique: true
    end

    create_table :catalog_entries do |t|
      t.string :name, null: false, index: { unique: true }
    end
  end
end
