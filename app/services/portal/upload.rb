require "stringio"
require "uri"

module Portal
  class Upload
    IMAGES = %w[image/png image/jpeg image/webp].freeze
    PDF = "application/pdf"
    DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    TYPES = {
      "contractFile" => [PDF, DOCX], "plannerFile" => [PDF], "tech" => [PDF],
      "photo" => IMAGES, "sketch" => IMAGES, "fitting" => IMAGES
    }.freeze
    MAX_SIZE = 8.megabytes
    FITTING_STATES = ["", "Aprovado", "Reprovado", "Aprovado com ajustes", "Repilotar"].freeze

    attr_reader :files, :value

    def initialize(field, request)
      @field = field
      @files = []
      @value = field == "fitting" ? fitting(request.request_parameters) : single(request)
    end

    private

    def fitting(params)
      data = %w[description status fit factory date videoTo notes].to_h do |key|
        [key, Launch.text(params, key, 3000)]
      end
      raise Error if data["description"].blank? || !FITTING_STATES.include?(data["status"])
      raise Error unless ["", "F", "M"].include?(data["fit"])
      Fields.date(data["date"])
      photos = params.fetch("photos", [])
      raise Error unless photos.is_a?(Array)
      data["photos"] = photos.map do |file|
        raise Error unless file.is_a?(ActionDispatch::Http::UploadedFile)
        add(file.tempfile, file.original_filename, file.content_type)
      end
      data.to_json
    end

    def single(request)
      raise Error if request.content_length.to_i > MAX_SIZE
      name = URI::DEFAULT_PARSER.unescape(request.headers["X-Filename"].to_s)
      content = request.body.read(MAX_SIZE + 1)
      raise Error unless content && !content.empty?
      add(StringIO.new(content.b), name, request.media_type).to_json
    end

    def add(io, name, type)
      raise Error, "O limite é 8 MB por arquivo." unless io.size.between?(1, MAX_SIZE)
      raise Error, "Formato inválido." unless TYPES.fetch(@field).include?(type)
      filename = ActiveStorage::Filename.new(name.presence || "Arquivo").sanitized.first(200)
      io.rewind
      # An extension alone must never certify a PDF or an image.
      detected = Marcel::MimeType.for(io)
      if type == DOCX && detected == "application/zip"
        io.rewind
        detected = Marcel::MimeType.for(io, name: filename)
      end
      io.rewind
      raise Error, "Conteúdo incompatível com o formato." unless detected == type
      @files << { io: io, filename: filename, content_type: type, identify: false }
      { name: filename, type: type }
    end
  end
end
