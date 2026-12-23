class AddAccessControls < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :manager, :boolean, default: false, null: false
    add_column :users, :display_name, :string
    add_column :users, :lock_version, :integer, default: 0, null: false
  end
end
