class Product < ApplicationRecord
  include PublicIdentifier
  belongs_to :supplier
  belongs_to :purchase_order
  has_many :revisions, as: :owner
  validate :same_supplier

  private

  def same_supplier
    errors.add(:purchase_order, :invalid) if purchase_order && supplier_id != purchase_order.supplier_id
  end
end
