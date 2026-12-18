class Supplier < ApplicationRecord
  include PublicIdentifier
  has_many :products
  has_many :users
  has_many :purchase_orders
  has_many :drop_accesses
  has_many :drops, through: :drop_accesses
  validates :name, presence: true, length: { maximum: 120 }
  validates :pilot_days, numericality: { only_integer: true, in: 1..365 }
end
