(function ($) {
  "use strict";
  $.fn.jQCloud3 = function (word_array, options) {
    // Reference to the container element
    var $this = this;
    // Namespace word ids to avoid collisions between multiple clouds
    var cloud_namespace = $this.attr('id') || Math.floor((Math.random() * 1000000)).toString(36);

    // Default options value
    var default_options = {
      width: $this.width(),
      height: $this.height(),
      center: {
        x: ((options && options.width) ? options.width : $this.width()) / 2.0,
        y: ((options && options.height) ? options.height : $this.height()) / 2.0
      },
      delayedMode: word_array.length > 50,
      shape: "rectangular", // It defaults to elliptic shape
      encodeURI: true,
      removeOverflowing: true,
      rotateRatio: 0.3,
      fontFamily: "Impact",
      background: ["#3366cc", "#dc3912", "#ff9900", "#109618", "#990099"],
      colors: ["#3a5707", "#724b0e", "#8ca316", "#3e340d", "#aa7220"],
      maxFontSize: 60
    };

    options = $.extend(default_options, options || {});

    // Add the "jqcloud" class to the container for easy CSS styling, set container width/height
    $this.addClass("jqcloud").width(options.width).height(options.height);

    // Container's CSS position cannot be 'static'
    if ($this.css("position") === "static") {
      $this.css("position", "relative");
    }

    var drawWordCloud = function () {
      // Helper function to test if an element overlaps others
      var hitTest = function (elem, other_elems) {
        // Pairwise overlap detection
        var overlapping = function (a, b) {

          var rectA = a.getBoundingClientRect();
          var rectB = b.getBoundingClientRect();

          return !(
            rectA.right < rectB.left ||
            rectA.left > rectB.right ||
            rectA.bottom < rectB.top ||
            rectA.top > rectB.bottom
          );
        };

        var i = 0;
        // Check elements for overlap one by one, stop and return false as soon as an overlap is found
        for (i = 0; i < other_elems.length; i++) {
          if (overlapping(elem, other_elems[i])) {
            return other_elems[i];
          }
        }
        return false;
      };

      // Make sure every weight is a number before sorting
      for (var i = 0; i < word_array.length; i++) {
        word_array[i].weight = parseFloat(word_array[i].weight, 10);
      }

      // Sort word_array from the word with the highest weight to the one with the lowest
      word_array.sort(function (a, b) {
        if (a.weight < b.weight) { return 1; }
        else if (a.weight > b.weight) { return -1; }
        else { return 0; }
      });

      var step = (options.shape === "rectangular") ? 18.0 : 2.0,
        already_placed_words = [],
        aspect_ratio = options.width / options.height;

      // Function to draw a word, by moving it in spiral until it finds a suitable empty place. This will be iterated on each word.
      var drawOneWord = function (index, word) {


        if (word.id === undefined) {
          word.id = word.text;
        }

        // Define the ID attribute of the span that will wrap the word, and the associated jQuery selector string
        var word_id = cloud_namespace + "_word_" + word.id,
          word_selector = "#" + word_id,
          angle = (word.angle !== undefined)
            ? word.angle
            : 6.28 * Math.random(),
          radius = (word.radius !== undefined)
            ? word.radius
            : 0.0,

          // Only used if option.shape == 'rectangular'
          steps_in_direction = 0.0,
          quarter_turns = 0.0,

          weight = 5,
          custom_class = "",
          inner_html = "",
          word_span;

        // Extend word html options with defaults
        word.html = $.extend(word.html, { id: word_id });

        // If custom class was specified, put them into a variable and remove it from html attrs, to avoid overwriting classes set by jQCloud
        if (word.html && word.html["class"]) {
          custom_class = word.html["class"];
          delete word.html["class"];
        }

        // Check if min(weight) > max(weight) otherwise use default
        if (word_array[0].weight > word_array[word_array.length - 1].weight) {
          // Linearly map the original weight to a discrete scale from 1 to 10
          weight = Math.round((word.weight - word_array[word_array.length - 1].weight) /
            (word_array[0].weight - word_array[word_array.length - 1].weight) * 9.0) + 1;
        }

        word_span = $('<span>').attr(word.html).addClass('w' + weight + " " + custom_class);

        if (word.color === undefined) {
          word.color = options.colors[
            Math.floor(Math.random() * options.colors.length)
          ];
        }

        if (word.background === undefined) {
          word.background = options.background[
            Math.floor(Math.random() * options.background.length)
          ];
        }

        if (word.rotate === undefined) {
          word.rotate = (Math.random() < options.rotateRatio) ? 90 : 0;
        }

        word_span.css({
          transform: "rotate(" + word.rotate + "deg)",
          color: word.color,
          //backgroundColor: word.background,
          fontFamily: word.font || options.fontFamily
        });

        // Append link if word.url attribute was set
        if (word.link) {
          // If link is a string, then use it as the link href
          if (typeof word.link === "string") {
            word.link = { href: word.link };
          }

          // Extend link html options with defaults
          if (options.encodeURI) {
            word.link = $.extend(word.link, { href: encodeURI(word.link.href).replace(/'/g, "%27") });
          }

          inner_html = $('<a>').attr(word.link).text(word.text);
        } else {
          inner_html = word.text;
        }
        word_span.append(inner_html);

        // Bind handlers to words
        if (!!word.handlers) {
          for (var prop in word.handlers) {
            if (word.handlers.hasOwnProperty(prop) && typeof word.handlers[prop] === 'function') {
              $(word_span).bind(prop, word.handlers[prop]);
            }
          }
        }

        $this.append(word_span);

        var rect = word_span[0].getBoundingClientRect();

        var width = rect.width,
          height = rect.height,
          left = (word.cx !== undefined)
            ? word.cx - width / 2
            : options.center.x - width / 2,

          top = (word.cy !== undefined)
            ? word.cy - height / 2
            : options.center.y - height / 2;

        // Save a reference to the style property, for better performance
        var word_style = word_span[0].style;
        word_style.position = "absolute";
        word_style.left = left + "px";
        word_style.top = top + "px";

        var collision;

        while (collision = hitTest(word_span[0], already_placed_words)) {
          // option shape is 'rectangular' so move the word in a rectangular spiral
          if (options.shape === "rectangular") {
            steps_in_direction++;
            if (steps_in_direction * step > (1 + Math.floor(quarter_turns / 2.0)) * step * ((quarter_turns % 4 % 2) === 0 ? 1 : aspect_ratio)) {
              steps_in_direction = 0.0;
              quarter_turns++;
            }
            switch (quarter_turns % 4) {
              case 1:
                left += step * aspect_ratio + Math.random() * 2.0;
                break;
              case 2:
                top -= step + Math.random() * 2.0;
                break;
              case 3:
                left -= step * aspect_ratio + Math.random() * 2.0;
                break;
              case 0:
                top += step + Math.random() * 2.0;
                break;
            }
          } else { // Default settings: elliptic spiral shape
            radius += step;
            angle += (index % 2 === 0 ? 1 : -1) * step;

            left = options.center.x - (width / 2.0) + (radius * Math.cos(angle)) * aspect_ratio;
            top = options.center.y + radius * Math.sin(angle) - (height / 2.0);
          }
          word_style.left = left + "px";
          word_style.top = top + "px";
        }


        // Don't render word if part of it would be outside the container
        if (options.removeOverflowing && (left < 0 || top < 0 || (left + width) > options.width || (top + height) > options.height)) {
          word_span.remove()
          return;
        }

        word.cx = left + width / 2;
        word.cy = top + height / 2;

        word.angle = angle;
        word.radius = radius;

        word.element = word_span;

        word_span.css({
          cursor: "pointer"
        });

        word_span.on("click", function () {

          $this.grow(word.id, 5);

        });

        word.left = left;
        word.top = top;

        word.width = width;
        word.height = height;

        already_placed_words.push(word_span[0]);

        // Invoke callback if existing
        if ($.isFunction(word.afterWordRender)) {
          word.afterWordRender.call(word_span);
        }
      };

      var drawOneWordDelayed = function (index) {
        index = index || 0;
        if (!$this.is(':visible')) { // if not visible then do not attempt to draw
          setTimeout(function () { drawOneWordDelayed(index); }, 10);
          return;
        }
        if (index < word_array.length) {
          drawOneWord(index, word_array[index]);
          setTimeout(function () { drawOneWordDelayed(index + 1); }, 10);
        } else {
          if ($.isFunction(options.afterCloudRender)) {
            options.afterCloudRender.call($this);
          }
        }
      };

      // Iterate drawOneWord on every word. The way the iteration is done depends on the drawing mode (delayedMode is true or false)
      if (options.delayedMode) {
        drawOneWordDelayed();
      }
      else {
        $.each(word_array, drawOneWord);
        if ($.isFunction(options.afterCloudRender)) {
          options.afterCloudRender.call($this);
        }
      }
    };

    $this.clear = function () {

      $this.empty();

    };

    $this.update = function (new_words) {

      word_array = new_words;

      $this.empty();

      drawWordCloud();
    };

    $this.grow = function (word_id, amount) {

      amount = amount || 1;

      var targetWord = null;

      for (var i = 0; i < word_array.length; i++) {
        if (word_array[i].id === word_id || word_array[i].text === word_id) {
          targetWord = word_array[i];
          break;
        }
      }

      if (!targetWord)
        return;

      var maxSize = targetWord.maxFontSize || options.maxFontSize;

      var frames = 25;

      function animateGrowth() {

        if (frames <= 0 || currentSize >= maxSize)
          return;

        var currentSize = parseFloat(targetWord.element.css("font-size"));

        var newSize = currentSize + amount / 25;

        if (newSize > maxSize) {
          newSize = maxSize;
        }

        targetWord.element.css({
          fontSize: newSize + "px"
        });

        $this.relax();

        frames--;

        requestAnimationFrame(animateGrowth);

      }

      animateGrowth();

    };

    $this.relax = function () {

      var changed = false;

      for (var i = 0; i < word_array.length; i++) {
        var word1 = word_array[i];

        if (!word1.element)
          continue;

        var rect1 = word1.element[0].getBoundingClientRect();

        for (var j = i + 1; j < word_array.length; j++) {
          var word2 = word_array[j];

          if (!word2.element)
            continue;

          var rect2 = word2.element[0].getBoundingClientRect();

          var overlap =
            !(
              rect1.right < rect2.left ||
              rect1.left > rect2.right ||
              rect1.bottom < rect2.top ||
              rect1.top > rect2.bottom
            );

          if (overlap) {
            

            changed = true;

            var center1x = rect1.left + rect1.width / 2;
            var center1y = rect1.top + rect1.height / 2;

            var center2x = rect2.left + rect2.width / 2;
            var center2y = rect2.top + rect2.height / 2;

            var dx = center2x - center1x;
            var dy = center2y - center1y;

            var length = Math.sqrt(dx * dx + dy * dy);

            if (length === 0)
              length = 1;

            dx /= length;
            dy /= length;

            var push = 0.5;

            word1.left -= dx * push;
            word1.top -= dy * push;

            word2.left += dx * push;
            word2.top += dy * push;

            word1.cx = word1.left + rect1.width / 2;
            word1.cy = word1.top + rect1.height / 2;

            word2.cx = word2.left + rect2.width / 2;
            word2.cy = word2.top + rect2.height / 2;

            word1.element.css({
              left: word1.left + "px",
              top: word1.top + "px"
            });

            word2.element.css({
              left: word2.left + "px",
              top: word2.top + "px"
            });

          }

        }

      }

      return changed;

    };


    // Delay execution so that the browser can render the page before the computatively intensive word cloud drawing
    setTimeout(function () { drawWordCloud(); }, 10);
    return $this;
  };
})(jQuery);
