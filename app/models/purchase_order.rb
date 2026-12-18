class PurchaseOrder < ApplicationRecord
  belongs_to :supplier
  has_many :products
  has_many :revisions, as: :owner
end
