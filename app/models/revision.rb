class Revision < ApplicationRecord
  belongs_to :owner, polymorphic: true
  has_many_attached :files
  validates :field, :author, presence: true
  validates :version, numericality: { only_integer: true, greater_than: 0 }

  def for_portal
    { field: field, value: value, version: version, author: author, updated: created_at.iso8601(6) }
  end
end
